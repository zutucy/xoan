/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import type { Request, Response, NextFunction } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { envConfig } from '../config/env.ts';
import { verifySessionPayload } from './crypto.ts';

export const SESSION_COOKIE_NAME = 'xoan_session';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const revokedSessionJtis = new Map<string, number>();

function pruneRevokedJtis(nowMs = Date.now()): void {
  if (revokedSessionJtis.size < 1000) return;
  for (const [jti, expMs] of revokedSessionJtis.entries()) {
    if (expMs <= nowMs) revokedSessionJtis.delete(jti);
  }
}

export function revokeSessionJti(jti: string, expMs: number): void {
  pruneRevokedJtis();
  revokedSessionJtis.set(jti, expMs);
}

export interface VerifiedCaller {
  uid: string;
  email?: string;
  emailVerified: boolean;
  signInProvider?: string;
  isAnonymous: boolean;
}

export interface SignedSessionClaims extends VerifiedCaller {
  iat: number;
  exp: number;
  jti: string;
}

export interface AuthenticatedRequest extends Request {
  caller?: VerifiedCaller;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedCaller> {
  const projectId = envConfig.firebase?.projectId;
  if (!projectId) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid) {
    throw new Error('INVALID_TOKEN');
  }
  const firebaseClaim =
    payload.firebase && typeof payload.firebase === 'object'
      ? (payload.firebase as Record<string, unknown>)
      : undefined;
  const signInProvider =
    firebaseClaim && typeof firebaseClaim.sign_in_provider === 'string'
      ? firebaseClaim.sign_in_provider
      : undefined;

  return {
    uid,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: Boolean(payload.email_verified),
    signInProvider,
    isAnonymous: signInProvider === 'anonymous' || !payload.email,
  };
}

export function verifySignedSessionCookie(req: Request): SignedSessionClaims | null {
  const raw = req.cookies?.[SESSION_COOKIE_NAME];
  if (!raw || typeof raw !== 'string') return null;
  const claims = verifySessionPayload<Partial<SignedSessionClaims>>(raw);
  if (
    !claims ||
    typeof claims.uid !== 'string' ||
    !claims.uid ||
    typeof claims.exp !== 'number' ||
    typeof claims.jti !== 'string' ||
    !claims.jti
  ) {
    return null;
  }
  if (claims.exp <= Date.now()) return null;
  if (revokedSessionJtis.has(claims.jti)) return null;

  return {
    uid: claims.uid,
    email: typeof claims.email === 'string' ? claims.email : undefined,
    emailVerified: Boolean(claims.emailVerified),
    signInProvider: typeof claims.signInProvider === 'string' ? claims.signInProvider : undefined,
    isAnonymous: Boolean(claims.isAnonymous),
    iat: Number(claims.iat || 0),
    exp: claims.exp,
    jti: claims.jti,
  };
}

export async function verifyFirebaseBearer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!envConfig.firebase?.projectId) {
      return res.status(503).json({
        code: 'FIREBASE_NOT_CONFIGURED',
        message: 'Firebase project configuration is missing.',
      });
    }
    try {
      req.caller = await verifyFirebaseIdToken(token);
      return next();
    } catch {
      return res.status(401).json({
        code: 'INVALID_TOKEN',
        message: 'Your session token has expired or is invalid.',
      });
    }
  }

  const cookieCaller = verifySignedSessionCookie(req);
  if (cookieCaller) {
    req.caller = {
      uid: cookieCaller.uid,
      email: cookieCaller.email,
      emailVerified: cookieCaller.emailVerified,
      signInProvider: cookieCaller.signInProvider,
      isAnonymous: cookieCaller.isAnonymous,
    };
    return next();
  }

  return res.status(401).json({
    code: 'UNAUTHORIZED',
    message: 'Authentication token required.',
  });
}

export function verifySameOriginCsrf(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (host && originHost !== host) {
        return res.status(403).json({ code: 'CSRF_ORIGIN_MISMATCH', message: 'Request origin mismatch.' });
      }
    } catch {
      return res.status(403).json({ code: 'CSRF_INVALID_ORIGIN', message: 'Invalid request origin.' });
    }
  } else if (!req.headers['x-requested-with'] && !req.headers.authorization) {
    return res.status(403).json({ code: 'CSRF_MISSING_HEADER', message: 'Missing CSRF header.' });
  }
  return next();
}
