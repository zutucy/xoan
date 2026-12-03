/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { envConfig } from './server/config/env.ts';
import { verifySameOriginCsrf } from './server/security/authMiddleware.ts';
import { v1Router } from './server/routes/v1.ts';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveRequestOrigin(req: express.Request): string {
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (
    configuredAppUrl &&
    configuredAppUrl !== 'MY_APP_URL' &&
    (configuredAppUrl.startsWith('https://') || configuredAppUrl.startsWith('http://'))
  ) {
    return configuredAppUrl.replace(/\/+$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${envConfig.port}`;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${host}`;
}

/**
 * Injects absolute, privacy-preserving generic XOAN Open Graph tags (never exposing
 * private video titles, thumbnails, uploaders, or activity metrics) for link previews.
 */
function injectPrivacySafeOgTags(html: string, req: express.Request): string {
  const origin = resolveRequestOrigin(req);
  const ogImageUrl = escapeHtmlAttr(`${origin}/og/xoan-share.png`);
  const safePath = req.originalUrl?.split('#')[0] || '/';
  const ogPageUrl = escapeHtmlAttr(`${origin}${safePath}`);

  let updated = html
    .replace(/content="\/og\/xoan-share\.png"/g, `content="${ogImageUrl}"`);

  if (!updated.includes('property="og:url"')) {
    updated = updated.replace(
      '</head>',
      `    <meta property="og:url" content="${ogPageUrl}" />\n  </head>`
    );
  }
  return updated;
}

function isSpaDocumentRequest(req: express.Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path || '/';
  if (
    p.startsWith('/v1/') ||
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/og/')
  ) {
    return false;
  }
  // Skip static files with an extension (e.g. .js, .css, .png, .ico, .map, .webmanifest)
  if (/\.[a-zA-Z0-9]{1,16}$/.test(p)) return false;
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Versioned REST API
  app.use('/v1', verifySameOriginCsrf, v1Router);

  if (!envConfig.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (!isSpaDocumentRequest(req)) return next();
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const withOg = injectPrivacySafeOgTags(transformed, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withOg);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const raw = fs.readFileSync(indexHtml, 'utf-8');
        const withOg = injectPrivacySafeOgTags(raw, req);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withOg);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(envConfig.port, '0.0.0.0', () => {
    console.log(`[xoan] server listening on http://0.0.0.0:${envConfig.port} (${envConfig.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start xoan server:', err);
  process.exit(1);
});
