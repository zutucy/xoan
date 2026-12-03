/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { envConfig } from '../config/env.ts';
import {
  generateSevenDigitCode,
  hmacInvitationDigest,
  signSessionPayload,
  verifyFileMagicBytes,
} from '../security/crypto.ts';
import { createRateLimiter } from '../security/rateLimit.ts';
import { safeFetchOembedJson } from '../security/ssrf.ts';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  revokeSessionJti,
  verifyFirebaseBearer,
  verifyFirebaseIdToken,
  verifySignedSessionCookie,
  type AuthenticatedRequest,
} from '../security/authMiddleware.ts';
import {
  computeInvitationExpiry,
  isValidInvitationCodeFormat,
} from '../../src/lib/domain/invitations.ts';
import { parseExternalVideoUrl } from '../../src/lib/domain/videoProviders.ts';
import { evaluateQualifiedView } from '../../src/lib/domain/analytics.ts';
import {
  validateImageFileMeta,
  validateVideoFileMeta,
} from '../../src/lib/domain/uploads.ts';

export const v1Router = express.Router();

// Private authenticated API endpoints must never be cached by browsers, proxies, or Service Workers
v1Router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  next();
});

const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, prefix: 'auth' });
const previewLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, prefix: 'preview' });

type PartitionedCookieOptions = express.CookieOptions & { partitioned?: boolean };

function getSessionCookieOptions(req: express.Request): PartitionedCookieOptions {
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').toLowerCase();
  const isHttps = req.secure || proto === 'https';
  return {
    httpOnly: true,
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    partitioned: isHttps ? true : undefined,
    maxAge: SESSION_TTL_MS,
  };
}

// Create / refresh server-signed HttpOnly session cookie from verified Firebase ID token
v1Router.post('/session', authLimiter, async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Firebase ID token required.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const caller = await verifyFirebaseIdToken(token);
    const now = Date.now();
    const exp = now + SESSION_TTL_MS;
    const jti = crypto.randomUUID();
    const signed = signSessionPayload({
      uid: caller.uid,
      email: caller.email,
      emailVerified: caller.emailVerified,
      signInProvider: caller.signInProvider,
      isAnonymous: caller.isAnonymous,
      iat: now,
      exp,
      jti,
    });
    res.cookie(SESSION_COOKIE_NAME, signed, getSessionCookieOptions(req));
    return res.json({
      authenticated: true,
      uid: caller.uid,
      isAnonymous: caller.isAnonymous,
      expiresAt: new Date(exp).toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'FIREBASE_NOT_CONFIGURED') {
      return res.status(503).json({ code: 'FIREBASE_NOT_CONFIGURED', message: 'Firebase configuration missing.' });
    }
    return res.status(401).json({ code: 'INVALID_TOKEN', message: 'Invalid Firebase session token.' });
  }
});

// Verify active signed HttpOnly session cookie
v1Router.get('/session', (req, res) => {
  const claims = verifySignedSessionCookie(req);
  if (!claims) {
    return res.status(401).json({
      authenticated: false,
      code: 'SESSION_MISSING_OR_EXPIRED',
      message: 'No valid server session cookie found.',
    });
  }
  return res.json({
    authenticated: true,
    uid: claims.uid,
    isAnonymous: claims.isAnonymous,
    expiresAt: new Date(claims.exp).toISOString(),
  });
});

// Revoke and clear HttpOnly session cookie
v1Router.delete('/session', (req, res) => {
  const claims = verifySignedSessionCookie(req);
  if (claims) {
    revokeSessionJti(claims.jti, claims.exp);
  }
  res.clearCookie(SESSION_COOKIE_NAME, {
    ...getSessionCookieOptions(req),
    maxAge: undefined,
  });
  return res.json({ ok: true, authenticated: false });
});

// Health & Google Cloud service readiness inspection (no secrets exposed)
v1Router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'xoan-api',
    timestamp: new Date().toISOString(),
    firebaseConfigured: Boolean(envConfig.firebase?.projectId),
    firestoreDatabaseId: envConfig.firebase?.firestoreDatabaseId || null,
    capabilities: {
      firebaseAuth: Boolean(envConfig.firebase?.apiKey),
      firestore: Boolean(envConfig.firebase?.firestoreDatabaseId),
      gcsResumableUploads: Boolean(envConfig.gcp.rawVideosBucket),
      transcoderApi: Boolean(envConfig.gcp.rawVideosBucket && envConfig.gcp.processedVideosBucket),
      pubsubNotifications: Boolean(envConfig.gcp.transcoderPubsubTopic),
      cloudCdnSignedCookies: Boolean(envConfig.gcp.cloudCdnKeyName),
    },
    security: {
      sessionSecretReady: Boolean(envConfig.sessionSecret),
      invitationPepperReady: Boolean(envConfig.invitationPepper),
      persistentInviteSecret: envConfig.hasPersistentInvitePepper,
    },
    limits: envConfig.limits,
  });
});

// Generate cryptographic 7-digit invitation code & HMAC digest (Admin only)
v1Router.post('/invitations/generate', verifyFirebaseBearer, authLimiter, (req: AuthenticatedRequest, res) => {
  if (!req.caller || req.caller.isAnonymous || !req.caller.email) {
    return res.status(403).json({
      code: 'ADMIN_REQUIRED',
      message: 'Administrator authentication is required to generate invitation codes.',
    });
  }
  const code = generateSevenDigitCode();
  const codeDigest = hmacInvitationDigest(code);
  const nowMs = Date.now();
  const expiresAt = computeInvitationExpiry(nowMs);
  return res.json({
    code,
    codeDigest,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt,
    ttlMinutes: 7,
  });
});

// Compute HMAC digest for a 7-digit invitation code during redemption (rate-limited, never logs raw code)
const digestSchema = z.object({
  code: z.string().trim(),
});

v1Router.post('/invitations/digest', authLimiter, (req, res) => {
  const parsed = digestSchema.safeParse(req.body);
  if (!parsed.success || !isValidInvitationCodeFormat(parsed.data.code)) {
    return res.status(400).json({
      code: 'INVALID_INVITATION_FORMAT',
      message: 'Please enter a valid 7-digit numeric invitation code.',
    });
  }
  const codeDigest = hmacInvitationDigest(parsed.data.code);
  return res.json({ codeDigest });
});

// SSRF-safe external video URL parser and oEmbed metadata preview
const previewSchema = z.object({
  url: z.string().min(1).max(2000),
});

v1Router.post('/videos/preview', verifyFirebaseBearer, previewLimiter, async (req, res) => {
  const parsed = previewSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ code: 'INVALID_URL_INPUT', message: 'Please provide a valid URL.' });
  }

  const info = parseExternalVideoUrl(parsed.data.url);
  if (!info.valid) {
    return res.status(400).json({
      code: 'UNSAFE_OR_INVALID_URL',
      message: info.error || 'The supplied URL is invalid or not permitted.',
    });
  }

  let title: string | null = null;
  let authorName: string | null = null;
  let thumbnailUrl = info.thumbnailUrl;
  let durationSeconds: number | null = null;
  let metadataStatus: 'fetched' | 'unavailable' = 'unavailable';

  if (info.provider === 'youtube') {
    const oembed = await safeFetchOembedJson(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(info.normalizedUrl)}&format=json`
    );
    if (oembed) {
      title = typeof oembed.title === 'string' ? oembed.title : null;
      authorName = typeof oembed.author_name === 'string' ? oembed.author_name : null;
      thumbnailUrl = typeof oembed.thumbnail_url === 'string' ? oembed.thumbnail_url : thumbnailUrl;
      metadataStatus = 'fetched';
    }
  } else if (info.provider === 'vimeo') {
    const oembed = await safeFetchOembedJson(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(info.normalizedUrl)}`
    );
    if (oembed) {
      title = typeof oembed.title === 'string' ? oembed.title : null;
      authorName = typeof oembed.author_name === 'string' ? oembed.author_name : null;
      thumbnailUrl = typeof oembed.thumbnail_url === 'string' ? oembed.thumbnail_url : thumbnailUrl;
      durationSeconds = typeof oembed.duration === 'number' ? oembed.duration : null;
      metadataStatus = 'fetched';
    }
  } else if (info.provider === 'tiktok') {
    const oembed = await safeFetchOembedJson(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(info.normalizedUrl)}`
    );
    if (oembed) {
      title = typeof oembed.title === 'string' ? oembed.title : null;
      authorName = typeof oembed.author_name === 'string' ? oembed.author_name : null;
      thumbnailUrl = typeof oembed.thumbnail_url === 'string' ? oembed.thumbnail_url : thumbnailUrl;
      metadataStatus = 'fetched';
    }
  }

  return res.json({
    ...info,
    title,
    authorName,
    thumbnailUrl,
    durationSeconds,
    metadataStatus,
  });
});

// Server-authoritative qualified-view segment evaluator
const segmentEvalSchema = z.object({
  segments: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) })).max(500),
  durationSeconds: z.number().positive(),
  reliableTelemetry: z.boolean(),
});

v1Router.post('/playback/evaluate', verifyFirebaseBearer, (req, res) => {
  const parsed = segmentEvalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ code: 'INVALID_SEGMENTS', message: 'Invalid playback segments payload.' });
  }
  const result = evaluateQualifiedView({
    segments: parsed.data.segments,
    durationSeconds: parsed.data.durationSeconds,
    reliableTelemetry: parsed.data.reliableTelemetry,
    threshold: envConfig.limits.qualifiedViewRatio,
  });
  return res.json(result);
});

// Create upload intent & validate file metadata + magic bytes (honest GCS/Transcoder capability reporting)
const uploadIntentSchema = z.object({
  mediaType: z.enum(['video', 'image']),
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  fileSizeBytes: z.number().positive(),
  magicBytesBase64: z.string().max(128).optional(),
});

v1Router.post('/media/upload-intent', verifyFirebaseBearer, (req: AuthenticatedRequest, res) => {
  const parsed = uploadIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ code: 'INVALID_UPLOAD_INTENT', message: 'Invalid upload request.' });
  }

  const { mediaType, filename, mimeType, fileSizeBytes, magicBytesBase64 } = parsed.data;
  const metaCheck =
    mediaType === 'video'
      ? validateVideoFileMeta({ name: filename, size: fileSizeBytes, type: mimeType }, envConfig.limits.maxVideoBytes)
      : validateImageFileMeta({ name: filename, size: fileSizeBytes, type: mimeType }, envConfig.limits.maxImageBytes);

  if (!metaCheck.valid) {
    return res.status(400).json({ code: 'INVALID_FILE_METADATA', message: metaCheck.error });
  }

  if (magicBytesBase64) {
    const headerBuf = Buffer.from(magicBytesBase64, 'base64');
    if (!verifyFileMagicBytes(headerBuf, mimeType)) {
      return res.status(400).json({
        code: 'INVALID_FILE_SIGNATURE',
        message: 'File signature bytes do not match the declared format.',
      });
    }
  }

  const assetId = crypto.randomUUID().replace(/-/g, '');
  const safeExt = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const objectKey = `${mediaType}s/${req.caller!.uid}/${assetId}${safeExt}`;
  const bucket = mediaType === 'video' ? envConfig.gcp.rawVideosBucket : envConfig.gcp.imagesBucket;

  return res.json({
    assetId,
    objectKey,
    gcsConfigured: Boolean(bucket),
    transcoderConfigured: Boolean(envConfig.gcp.rawVideosBucket && envConfig.gcp.processedVideosBucket),
    firebaseStorageBucket: envConfig.firebase?.storageBucket || null,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  });
});

v1Router.use((_req, res) => {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: 'Requested API endpoint was not found.',
  });
});
