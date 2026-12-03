/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

export type InvitationType = 'onboarding' | 'recovery';
export type InvitationStatus = 'active' | 'redeemed' | 'expired' | 'revoked';

export const INVITATION_CODE_LENGTH = 7;
export const INVITATION_TTL_MS = 7 * 60 * 1000; // 7 minutes

export function normalizeInvitationInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, INVITATION_CODE_LENGTH);
}

export function isValidInvitationCodeFormat(code: string): boolean {
  return /^\d{7}$/.test(code);
}

export function computeInvitationExpiry(createdAtMs: number): string {
  return new Date(createdAtMs + INVITATION_TTL_MS).toISOString();
}

export function evaluateInvitationStatus(
  record: { status: InvitationStatus; expiresAt: string },
  nowMs: number = Date.now()
): { valid: boolean; effectiveStatus: InvitationStatus; reason?: string } {
  if (record.status === 'redeemed') {
    return { valid: false, effectiveStatus: 'redeemed', reason: 'This invitation code has already been used.' };
  }
  if (record.status === 'revoked') {
    return { valid: false, effectiveStatus: 'revoked', reason: 'This invitation code has been revoked by an administrator.' };
  }
  const expiresMs = Date.parse(record.expiresAt);
  if (Number.isNaN(expiresMs) || nowMs > expiresMs || record.status === 'expired') {
    return { valid: false, effectiveStatus: 'expired', reason: 'This invitation code has expired (codes are valid for 7 minutes).' };
  }
  return { valid: true, effectiveStatus: 'active' };
}

export function formatRemainingTime(expiresAtIso: string, nowMs: number = Date.now()): string {
  const diffMs = Date.parse(expiresAtIso) - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expired';
  const totalSeconds = Math.ceil(diffMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
