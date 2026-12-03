# Security Summary

- **Firestore Engagement & View Hardening**: Deployed updated `firestore.rules` enforcing zero-initialized engagement counters (`likesCount`, `savesCount`, `qualifiedViewsCount`, `externalOpensCount`, `totalWatchSeconds`) on video creation, strict per-update bounds (`qualifiedViewsCount` max `+1`, `likesCount`/`savesCount` `-1..+1`, `externalOpensCount` `0..+1`, `totalWatchSeconds` `0..+300`) on counter updates, strict `YYYY-MM-DD` regex validation and duration caps (`<= 86400s`) on `qualifiedViews`, and fail-closed default-deny rules across all collections (`users`, `videos`, `admins`, `invitations`, `auditLogs`, `adminConfig`).
- **Authenticated API & SSRF Guard**: Added Firebase ID-token bearer verification (`verifyFirebaseBearer`) to `POST /v1/videos/preview` in `server/routes/v1.ts` (and `requireAuth: true` in `src/lib/api/client.ts`) alongside strict domain-allowlisted oEmbed fetching and IP/scheme filtering (`server/security/ssrf.ts`), joining `/v1/media/upload-intent`, `/v1/playback/evaluate`, and `/v1/invitations/generate` as authenticated-only routes.
- **Session Cookie & CSRF Hardening**: `xoan_session` HttpOnly cookies are HMAC-SHA256 signed with JTI revocation support, `SameSite=None`, `Secure`, and CHIPS `Partitioned` attributes on HTTPS requests, backed by same-origin CSRF header verification (`verifySameOriginCsrf`) and `Cache-Control: private, no-store, max-age=0` on all `/v1/*` routes.
- **Open-Redirect Protection & PWA Cache Isolation**: All `?next=` redirect parameters are sanitized via `sanitizeNextPath` (rejecting protocol-relative `//`, external schemes, backslashes, and auth-loop targets). The Workbox Service Worker strictly caches static build assets and routes `/v1/*`, `/og/*`, and all `*.googleapis.com` endpoints as `NetworkOnly`.
- **Dependency Audit Status**: `package-lock.json` is not present in the workspace so `npm audit` could not be run offline; server and domain packages (`express`, `cookie-parser`, `jose`, `zod`, `firebase`, `vite-plugin-pwa`) were verified at current major releases and `npm run lint:rules` + `npm run lint` passed cleanly.

## PoC Verification

1. **Unauthenticated Member API Access (`POST /v1/videos/preview`, `/v1/media/upload-intent`, `/v1/playback/evaluate`)**:
   - Verified via live `curl` against `http://localhost:3000`: requests without a valid `Authorization: Bearer <token>` header returned HTTP `401` (`{"code":"UNAUTHORIZED","message":"Authentication token required."}`).
2. **Cross-Origin CSRF Enforcement (`POST /v1/session`)**:
   - Verified via live `curl` with `-H "Origin: https://evil.example"`: rejected with HTTP `403`.
3. **Partitioned HTTPS Session Cookie Headers (`DELETE /v1/session`)**:
   - Verified via live `curl` with `-H "X-Forwarded-Proto: https"` and same-origin header: server emitted `Set-Cookie: xoan_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; Partitioned; SameSite=None`.
4. **Firestore Unauthenticated Read Isolation**:
   - Verified via live Firestore REST API calls against project `forward-beaker-kg33w` database `ai-studio-f7266510-b5ce-4973-a437-06c3a193918f`: unauthenticated GET requests to `videos`, `users`, and `admins` returned HTTP `403`.
5. **Client-Side View Manipulation & Orphan Prevention**:
   - Verified `firestore.rules` via `npm run lint:rules` and deployed via Firebase rules deployment; verified 7% (`0.07`) threshold, segment overlap merging, SSRF URL blocking, open-redirect sanitization, HMAC cookie tampering, and magic-byte verification via `npm test` (`15/15` passing).
6. **PWA Offline Shell & Privacy-Safe Open Graph Verification**:
   - Verified live headless Chromium session (`playwright-cli`) against production server (`NODE_ENV=production`): Service Worker (`/sw.js`) reached `activated` state, offline reload rendered the shell + XOAN Offline Banner without leaking user data, and `/videos/demo_vid_123` emitted generic non-identifying OG meta tags (`xoan — A private place for videos.`).
