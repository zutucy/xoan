/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInvitationExpiry,
  evaluateInvitationStatus,
  isValidInvitationCodeFormat,
  normalizeInvitationInput,
  INVITATION_TTL_MS,
} from './invitations';
import {
  isSafeExternalHttpUrl,
  parseExternalVideoUrl,
} from './videoProviders';
import {
  buildQualifiedViewId,
  calculateTrendingScore,
  computeMostWatchedVideos,
  evaluateMonthlyPersonalRecord,
  evaluateQualifiedView,
  getAnalyticsWindowKeys,
  getDateKeyForOffsetDays,
  mergeWatchedSegments,
  QUALIFIED_VIEW_THRESHOLD,
} from './analytics';
import {
  buildInviteUrlWithNext,
  buildProfileSetupUrlWithNext,
  sanitizeNextPath,
} from './redirects';
import { computeBackoffDelayMs, parseRetryAfterMs, withRetry } from '../retry';
import { rankRecommendedVideos } from './recommendations';
import {
  canPublishUploadedVideo,
  validateImageFileMeta,
  validateVideoFileMeta,
} from './uploads';
import {
  canCreateAdditionalAdmin,
  canDeleteVideoPost,
  canEditVideoPost,
  sanitizePublicVideoPost,
} from './permissions';

test('invitation code formatting and 7-minute expiry rules', () => {
  assert.equal(normalizeInvitationInput('12a-34b56789'), '1234567');
  assert.equal(isValidInvitationCodeFormat('0482915'), true);
  assert.equal(isValidInvitationCodeFormat('123456'), false);
  assert.equal(isValidInvitationCodeFormat('12345678'), false);
  assert.equal(isValidInvitationCodeFormat('123456a'), false);

  const now = 1_700_000_000_000;
  const expiresAt = computeInvitationExpiry(now);
  assert.equal(Date.parse(expiresAt), now + INVITATION_TTL_MS);

  assert.equal(evaluateInvitationStatus({ status: 'active', expiresAt }, now + 60_000).valid, true);
  assert.equal(evaluateInvitationStatus({ status: 'active', expiresAt }, now + INVITATION_TTL_MS + 1).effectiveStatus, 'expired');
  assert.equal(evaluateInvitationStatus({ status: 'redeemed', expiresAt }, now + 10_000).effectiveStatus, 'redeemed');
  assert.equal(evaluateInvitationStatus({ status: 'revoked', expiresAt }, now + 10_000).effectiveStatus, 'revoked');
});

test('SSRF URL validation blocks local, private, and non-HTTP schemes', () => {
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)').safe, false);
  assert.equal(isSafeExternalHttpUrl('file:///etc/passwd').safe, false);
  assert.equal(isSafeExternalHttpUrl('http://127.0.0.1:3000/admin').safe, false);
  assert.equal(isSafeExternalHttpUrl('http://localhost:8080').safe, false);
  assert.equal(isSafeExternalHttpUrl('http://169.254.169.254/latest/meta-data/').safe, false);
  assert.equal(isSafeExternalHttpUrl('http://10.0.0.5/video.mp4').safe, false);
  assert.equal(isSafeExternalHttpUrl('https://192.168.1.10/test').safe, false);
  assert.equal(isSafeExternalHttpUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ').safe, true);
});

test('external video provider parsing & honest capability detection', () => {
  const yt = parseExternalVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.valid, true);
  assert.equal(yt.provider, 'youtube');
  assert.equal(yt.externalVideoId, 'dQw4w9WgXcQ');
  assert.equal(yt.capabilities.embeddable, true);
  assert.equal(yt.capabilities.reliableWatchTime, true);

  const vimeo = parseExternalVideoUrl('https://vimeo.com/76979871');
  assert.equal(vimeo.valid, true);
  assert.equal(vimeo.provider, 'vimeo');
  assert.equal(vimeo.externalVideoId, '76979871');
  assert.equal(vimeo.capabilities.embeddable, true);

  const ig = parseExternalVideoUrl('https://www.instagram.com/reel/ABC123xyz/');
  assert.equal(ig.valid, true);
  assert.equal(ig.provider, 'instagram');
  assert.equal(ig.capabilities.embeddable, false);
  assert.equal(ig.capabilities.reliableWatchTime, false);
});

test('7% unique segment merging prevents seeking and overlap inflation', () => {
  assert.equal(QUALIFIED_VIEW_THRESHOLD, 0.07);

  const merged = mergeWatchedSegments(
    [
      { start: 0, end: 4 },
      { start: 2, end: 5 },
      { start: 20, end: 22 },
    ],
    100
  );
  assert.deepEqual(merged, [
    { start: 0, end: 5 },
    { start: 20, end: 22 },
  ]);

  const under = evaluateQualifiedView({
    segments: [{ start: 0, end: 6.9 }],
    durationSeconds: 100,
    reliableTelemetry: true,
  });
  assert.equal(under.qualified, false);

  const exact = evaluateQualifiedView({
    segments: [{ start: 0, end: 5 }, { start: 3, end: 7 }],
    durationSeconds: 100,
    reliableTelemetry: true,
  });
  assert.equal(exact.uniqueSeconds, 7);
  assert.equal(exact.coverageRatio, 0.07);
  assert.equal(exact.qualified, true);

  const zeroDuration = evaluateQualifiedView({
    segments: [{ start: 0, end: 15 }],
    durationSeconds: 0,
    reliableTelemetry: true,
  });
  assert.equal(zeroDuration.qualified, false);

  const unsupported = evaluateQualifiedView({
    segments: [{ start: 0, end: 50 }],
    durationSeconds: 100,
    reliableTelemetry: false,
  });
  assert.equal(unsupported.qualified, false);

  assert.equal(
    buildQualifiedViewId('vid1', 'user1', '2026-12-03T14:22:00.000Z'),
    'vid1_user1_2026-12-03'
  );
  assert.equal(
    buildQualifiedViewId('vid1', 'user1', '2026-12-03T23:59:59.999Z'),
    'vid1_user1_2026-12-03'
  );
});

test('trending score, monthly personal record, and date window logic', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');
  const recentHigh = calculateTrendingScore(
    { qualifiedViewsCount: 20, totalWatchSeconds: 1200, likesCount: 5, savesCount: 3, publishedAtIso: '2026-12-03T10:00:00.000Z' },
    now
  );
  const oldLow = calculateTrendingScore(
    { qualifiedViewsCount: 2, totalWatchSeconds: 60, likesCount: 0, savesCount: 0, publishedAtIso: '2026-10-01T10:00:00.000Z' },
    now
  );
  assert.ok(recentHigh > oldLow);

  const newRec = evaluateMonthlyPersonalRecord({
    monthKey: '2026-11',
    monthActiveSeconds: 7200,
    existingRecords: [{ monthKey: '2026-10', activeSeconds: 5400 }],
  });
  assert.equal(newRec.isNewRecord, true);
  assert.equal(newRec.previousRecordSeconds, 5400);

  const equalRec = evaluateMonthlyPersonalRecord({
    monthKey: '2026-11',
    monthActiveSeconds: 5400,
    existingRecords: [{ monthKey: '2026-10', activeSeconds: 5400 }],
  });
  assert.equal(equalRec.isNewRecord, false);

  assert.equal(getDateKeyForOffsetDays(0, now), '2026-12-03');
  assert.equal(getDateKeyForOffsetDays(-1, now), '2026-12-02');
  assert.deepEqual(getAnalyticsWindowKeys('today', now), { mode: 'exact_day', targetKey: '2026-12-03' });
  assert.deepEqual(getAnalyticsWindowKeys('yesterday', now), { mode: 'exact_day', targetKey: '2026-12-02' });
  assert.deepEqual(getAnalyticsWindowKeys('7d', now), { mode: 'min_day', minDateKey: '2026-11-27' });

  const mostWatched = computeMostWatchedVideos(
    [
      { videoId: 'v1', verifiedWatchSeconds: 420, progressPercent: 80, completed: false, lastWatchedAt: '2026-12-03T10:00:00.000Z' },
      { videoId: 'v2', verifiedWatchSeconds: 950, progressPercent: 100, completed: true, lastWatchedAt: '2026-12-02T10:00:00.000Z' },
    ],
    [
      { id: 'v1', title: 'Clip One', categoryId: 'cat_cinema', provider: 'youtube' },
      { id: 'v2', title: 'Clip Two', categoryId: 'cat_tech', provider: 'vimeo' },
    ],
    { cat_cinema: 'Film & Cinema', cat_tech: 'Tech & Craft' }
  );
  assert.equal(mostWatched[0]?.videoId, 'v2');
  assert.equal(mostWatched[0]?.categoryName, 'Tech & Craft');
});

test('personalized recommendations rank affinity, diversity, and dismiss filters', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');
  const baseVideo = {
    sourceType: 'external' as const,
    provider: 'youtube' as const,
    submittedByUserId: 'u1',
    visibility: 'members' as const,
    processingStatus: 'ready' as const,
    publicationStatus: 'published' as const,
    likesCount: 2,
    savesCount: 1,
    qualifiedViewsCount: 5,
    totalWatchSeconds: 300,
    createdAt: '2026-12-03T08:00:00.000Z',
    updatedAt: '2026-12-03T08:00:00.000Z',
    publishedAt: '2026-12-03T08:00:00.000Z',
  };

  const videos = [
    { ...baseVideo, id: 'v_tech_watched', title: 'Tech Watched', categoryId: 'cat_tech', tags: ['rust', 'systems'] },
    { ...baseVideo, id: 'v_tech_new', title: 'Tech New', categoryId: 'cat_tech', tags: ['rust', 'systems'] },
    { ...baseVideo, id: 'v_comedy_old', title: 'Comedy Old', categoryId: 'cat_comedy', tags: ['standup'], publishedAt: '2026-09-01T08:00:00.000Z' },
    { ...baseVideo, id: 'v_dismissed', title: 'Dismissed Video', categoryId: 'cat_tech', tags: ['rust'] },
  ];

  const ranked = rankRecommendedVideos(
    videos,
    {
      likedVideoIds: new Set(['v_tech_watched']),
      savedRecords: [],
      watchHistory: [
        {
          videoId: 'v_tech_watched',
          userId: 'u2',
          lastPositionSeconds: 180,
          durationSeconds: 180,
          progressPercent: 100,
          verifiedWatchSeconds: 180,
          completed: true,
          lastWatchedAt: '2026-12-03T10:00:00.000Z',
          updatedAt: '2026-12-03T10:00:00.000Z',
        },
      ],
      dismissedVideoIds: new Set(['v_dismissed']),
      nowMs: now,
    },
    { limit: 10 }
  );

  assert.equal(ranked.some((v) => v.id === 'v_dismissed'), false);
  // Fresh unwatched video matching affinity outranks completed video and old unrelated category
  assert.equal(ranked[0]?.id, 'v_tech_new');
});

test('upload validation and publish gating', () => {
  assert.equal(validateVideoFileMeta({ name: 'clip.mp4', size: 1024, type: 'video/mp4' }).valid, true);
  assert.equal(validateVideoFileMeta({ name: 'empty.mp4', size: 0, type: 'video/mp4' }).valid, false);
  assert.equal(validateVideoFileMeta({ name: 'bad.exe', size: 1024, type: 'application/octet-stream' }).valid, false);
  assert.equal(validateImageFileMeta({ name: 'thumb.webp', size: 50_000, type: 'image/webp' }).valid, true);
  assert.equal(validateImageFileMeta({ name: 'thumb.gif', size: 50_000, type: 'image/gif' }).valid, false);

  assert.equal(canPublishUploadedVideo('processing'), false);
  assert.equal(canPublishUploadedVideo('failed'), false);
  assert.equal(canPublishUploadedVideo('ready'), true);
});

test('RBAC two-admin cap and public submitter privacy', () => {
  assert.equal(canCreateAdditionalAdmin({ actorRole: 'admin', activeAdminsCount: 1 }).allowed, false);
  assert.equal(canCreateAdditionalAdmin({ actorRole: 'owner', activeAdminsCount: 2 }).allowed, false);
  assert.equal(canCreateAdditionalAdmin({ actorRole: 'owner', activeAdminsCount: 1 }).allowed, true);

  assert.equal(canEditVideoPost({ actorUid: 'u1', actorRole: 'member', postOwnerUid: 'u1' }), true);
  assert.equal(canEditVideoPost({ actorUid: 'u2', actorRole: 'admin', postOwnerUid: 'u1' }), false);
  assert.equal(canDeleteVideoPost({ actorUid: 'u2', actorRole: 'admin', postOwnerUid: 'u1' }), true);

  const sanitizedForOther = sanitizePublicVideoPost(
    { id: 'v1', title: 'Test', submittedByUserId: 'u1', hideSubmitterPublicly: true },
    'u2',
    'member'
  );
  assert.equal(sanitizedForOther.submittedByUserId, undefined);
  assert.equal(sanitizedForOther.isOwner, false);

  const sanitizedForAdmin = sanitizePublicVideoPost(
    { id: 'v1', title: 'Test', submittedByUserId: 'u1', hideSubmitterPublicly: true },
    'admin1',
    'admin'
  );
  assert.equal(sanitizedForAdmin.submittedByUserId, 'u1');
});

test('safe next-path redirect sanitization prevents open redirects and auth loops', () => {
  assert.equal(sanitizeNextPath('/videos/vid_123?t=10'), '/videos/vid_123?t=10');
  assert.equal(sanitizeNextPath('  /explore?cat=tech  '), '/explore?cat=tech');
  assert.equal(sanitizeNextPath('//evil.com'), '/home');
  assert.equal(sanitizeNextPath('https://evil.com/phish'), '/home');
  assert.equal(sanitizeNextPath('javascript:alert(1)'), '/home');
  assert.equal(sanitizeNextPath('/\\evil.com'), '/home');
  assert.equal(sanitizeNextPath('/invite'), '/home');
  assert.equal(sanitizeNextPath('/profile-setup?next=/home'), '/home');
  assert.equal(sanitizeNextPath('/403'), '/home');
  assert.equal(sanitizeNextPath('/404'), '/home');

  assert.equal(
    buildInviteUrlWithNext('/videos/vid_123?t=15'),
    '/invite?next=%2Fvideos%2Fvid_123%3Ft%3D15'
  );
  assert.equal(buildInviteUrlWithNext('//evil.com'), '/invite');
  assert.equal(
    buildProfileSetupUrlWithNext('/videos/vid_123'),
    '/profile-setup?next=%2Fvideos%2Fvid_123'
  );
  assert.equal(buildProfileSetupUrlWithNext('/home'), '/profile-setup');
});

test('retry helper honors Retry-After bounds, backoff, shouldRetry, and AbortSignal', async () => {
  assert.equal(parseRetryAfterMs('5'), 5000);
  assert.equal(parseRetryAfterMs('999'), 30000);
  assert.equal(parseRetryAfterMs('invalid'), null);
  const backoff0 = computeBackoffDelayMs(0, 100, 1000);
  assert.ok(backoff0 >= 100 && backoff0 <= 125);

  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts++;
      if (attempts < 3) throw new Error('transient');
      return 'ok';
    },
    { maxRetries: 3, baseDelayMs: 5, maxDelayMs: 10 }
  );
  assert.equal(result, 'ok');
  assert.equal(attempts, 3);

  let nonRetryAttempts = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          nonRetryAttempts++;
          throw new Error('fatal');
        },
        { maxRetries: 3, baseDelayMs: 5, shouldRetry: () => false }
      ),
    /fatal/
  );
  assert.equal(nonRetryAttempts, 1);

  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    () => withRetry(async () => 'never', { signal: ac.signal }),
    (err: Error) => err.name === 'AbortError'
  );
});

