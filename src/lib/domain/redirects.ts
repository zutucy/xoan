/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

const BLOCKED_REDIRECT_PREFIXES = ['/invite', '/profile-setup', '/403', '/404'];

/**
 * Validates and normalizes internal post-auth redirect targets (`?next=...`).
 * Strictly blocks open redirects (external origins, protocol-relative //,
 * non-http schemes, backslashes, control characters) and infinite auth loops.
 */
export function sanitizeNextPath(raw?: string | null, fallback = '/home'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Reject control characters, backslashes, protocol-relative //, or explicit scheme:
  if (/[\x00-\x1f\\]/.test(trimmed)) return fallback;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  if (/^\/[a-zA-Z0-9+.-]+:/i.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, 'https://xoan.internal');
    if (parsed.origin !== 'https://xoan.internal') return fallback;
    const normalized = `${parsed.pathname}${parsed.search}`;
    if (!normalized.startsWith('/') || normalized.startsWith('//')) return fallback;

    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerPath === '/' ||
      BLOCKED_REDIRECT_PREFIXES.some((prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`))
    ) {
      return fallback;
    }
    return normalized;
  } catch {
    return fallback;
  }
}

export function buildInviteUrlWithNext(currentPathAndSearch: string): string {
  const safeTarget = sanitizeNextPath(currentPathAndSearch, '');
  if (!safeTarget) return '/invite';
  return `/invite?next=${encodeURIComponent(safeTarget)}`;
}

export function buildProfileSetupUrlWithNext(nextPath?: string | null): string {
  const safeTarget = sanitizeNextPath(nextPath, '');
  if (!safeTarget || safeTarget === '/home') return '/profile-setup';
  return `/profile-setup?next=${encodeURIComponent(safeTarget)}`;
}
