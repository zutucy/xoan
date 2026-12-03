/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSevenDigitCode,
  hashPasswordScrypt,
  hmacInvitationDigest,
  signSessionPayload,
  verifyFileMagicBytes,
  verifyPasswordScrypt,
  verifySessionPayload,
} from './crypto';
import {
  SESSION_COOKIE_NAME,
  revokeSessionJti,
  verifySignedSessionCookie,
} from './authMiddleware';

test('7-digit cryptographic code generation and HMAC digest determinism', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateSevenDigitCode();
    assert.match(code, /^\d{7}$/);
  }
  const d1 = hmacInvitationDigest('4829103');
  const d2 = hmacInvitationDigest(' 4829103 ');
  const d3 = hmacInvitationDigest('4829104');
  assert.equal(d1, d2);
  assert.notEqual(d1, d3);
  assert.equal(d1.length, 64);
});

test('scrypt password hashing and constant-time verification', () => {
  const hash = hashPasswordScrypt('S3cureAdminPass!2026');
  assert.equal(verifyPasswordScrypt('S3cureAdminPass!2026', hash), true);
  assert.equal(verifyPasswordScrypt('WrongPassword', hash), false);
  assert.equal(verifyPasswordScrypt('S3cureAdminPass!2026', 'malformed'), false);
});

test('HMAC session payload signing and tamper detection', () => {
  const token = signSessionPayload({ uid: 'user_123', role: 'member', exp: 9999999999 });
  const verified = verifySessionPayload<{ uid: string; role: string }>(token);
  assert.deepEqual(verified, { uid: 'user_123', role: 'member', exp: 9999999999 });

  const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
  assert.equal(verifySessionPayload(tampered), null);
  assert.equal(verifySessionPayload('not-a-token'), null);
});

test('magic-byte signature checks reject spoofed extensions', () => {
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webpHeader = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'latin1');
  const mp4Header = Buffer.from('\x00\x00\x00\x18ftypisom', 'latin1');
  const webmHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
  const textSpoof = Buffer.from('<script>alert(1)</script>', 'utf-8');

  assert.equal(verifyFileMagicBytes(jpegHeader, 'image/jpeg'), true);
  assert.equal(verifyFileMagicBytes(pngHeader, 'image/png'), true);
  assert.equal(verifyFileMagicBytes(webpHeader, 'image/webp'), true);
  assert.equal(verifyFileMagicBytes(mp4Header, 'video/mp4'), true);
  assert.equal(verifyFileMagicBytes(mp4Header, 'video/quicktime'), true);
  assert.equal(verifyFileMagicBytes(webmHeader, 'video/webm'), true);

  assert.equal(verifyFileMagicBytes(textSpoof, 'image/png'), false);
  assert.equal(verifyFileMagicBytes(textSpoof, 'video/mp4'), false);
  assert.equal(verifyFileMagicBytes(jpegHeader, 'image/png'), false);
});

test('signed session cookie verifies valid claims, rejects expiry, and honors JTI revocation', () => {
  const now = Date.now();
  const validToken = signSessionPayload({
    uid: 'user_abc',
    email: 'member@example.com',
    emailVerified: true,
    signInProvider: 'password',
    isAnonymous: false,
    iat: now,
    exp: now + 60_000,
    jti: 'jti_valid_1',
  });
  const verified = verifySignedSessionCookie({ cookies: { [SESSION_COOKIE_NAME]: validToken } } as never);
  assert.ok(verified);
  assert.equal(verified?.uid, 'user_abc');
  assert.equal(verified?.jti, 'jti_valid_1');

  revokeSessionJti('jti_valid_1', now + 60_000);
  assert.equal(
    verifySignedSessionCookie({ cookies: { [SESSION_COOKIE_NAME]: validToken } } as never),
    null
  );

  const expiredToken = signSessionPayload({
    uid: 'user_abc',
    iat: now - 120_000,
    exp: now - 1_000,
    jti: 'jti_expired_1',
  });
  assert.equal(
    verifySignedSessionCookie({ cookies: { [SESSION_COOKIE_NAME]: expiredToken } } as never),
    null
  );
});

