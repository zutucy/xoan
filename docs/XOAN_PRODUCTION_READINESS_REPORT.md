# XOAN — Production Readiness, PWA & Security Verification Report

**Date:** 2026-12-03  
**Project:** XOAN (`forward-beaker-kg33w` / Firestore `ai-studio-f7266510-b5ce-4973-a437-06c3a193918f`)  
**Dev URL:** `https://ais-dev-bu5zjy6rbhlfhojvgpyir5-394885885613.asia-east1.run.app`  
**Shared/Live URL:** `https://ais-pre-bu5zjy6rbhlfhojvgpyir5-394885885613.asia-east1.run.app`

---

## 1. Complete Audit Summary
- **Frontend & Routing (`src/App.tsx`, `src/pages/*`)**: Audited all member, public legal (`/legal/*`), entry (`/invite`, `/profile-setup`), and admin (`/admin/*`) routes. Added fallback direct lookup (`getVideoById`) on `VideoWatchPage.tsx` for valid unlisted/direct-linked posts, plus `try/catch` + offline checks on `CollectionsPage.tsx`, `NotificationsPage.tsx`, and `SettingsPage.tsx`.
- **Backend API (`server.ts`, `server/routes/v1.ts`)**: Hardened `/v1/videos/preview` with `verifyFirebaseBearer` authentication, added CHIPS `Partitioned` flag on HTTPS `xoan_session` cookies, widened `isSpaDocumentRequest` static extension pattern so `.webmanifest` is never intercepted as HTML, and verified `private, no-store, max-age=0` headers across `/v1/*`.
- **Database & Rules (`firestore.rules`, `src/lib/firebase/dbService.ts`)**: Hardened video counter integrity on create and engagement updates, validated `YYYY-MM-DD` `dayBucket` and watch-duration caps on `qualifiedViews`, and prevented orphaned `qualifiedViews` documents on missing/removed videos. Rules passed `npm run lint:rules` and were deployed cleanly to Firebase.
- **PWA Compliance (`vite.config.ts`, `index.html`, `src/lib/pwa/usePWA.tsx`, `src/hooks/usePWAInstall.ts`, `src/components/pwa/PWAInstallControls.tsx`)**: Generated square & maskable XOAN PNG icons (`192x192`, `512x512`, `maskable` `512x512`, `180x180` `apple-touch-icon.png`), configured full Web App Manifest + prompt-based Workbox Service Worker with strict `NetworkOnly` separation for `/v1/*` and Google/Firebase APIs, and added non-intrusive install & iOS Safari Add-to-Home-Screen UX.

## 2. View / Views System & 7% Threshold Verification
- **Threshold (`0.07`)**: Verified `QUALIFIED_VIEW_THRESHOLD = 0.07` across `src/lib/domain/analytics.ts`, `server/config/env.ts`, `firestore.rules`, and `src/lib/domain/domain.test.ts` (including boundary `6.9%` vs `7.0%` tests).
- **Transaction & Rule Fixes**:
  1. `dbService.ts` `recordQualifiedViewIfEligible`: Reordered transaction check so `!videoSnap.exists()` or `visibility === 'removed'` aborts before writing `qualifiedViews`.
  2. `dbService.ts` `upsertWatchProgress`: Clamped per-flush `totalWatchSeconds` increment to `300s` to stay aligned with hardened Firestore rules.
  3. `firestore.rules`: Prevented arbitrary client counter manipulation (`qualifiedViewsCount` max `+1`, `likesCount`/`savesCount` `-1..+1`, `externalOpensCount` `0..+1`, `totalWatchSeconds` `0..+300`) and enforced `dayBucket` `YYYY-MM-DD` validation.
  4. `VideoWatchPage.tsx`: Added direct `getVideoById(videoId)` fallback when opening a valid video absent from the default published subscription.

## 3. Sidebar & Collapsible Navigation Verification
- Desktop collapsible sidebar (`AppShell.tsx`, `xoan_sidebar_collapsed`) and Explore collapsible filter drawer (`ExplorePage.tsx`, local state) operate independently, preserve layout integrity across route transitions, and clear hover tooltips cleanly on collapse/expand and navigation.

## 4. Progressive Web App (PWA) Implementation
- **Icons Generated (from XOAN orange X artwork on `#0D0F12`)**:
  - `public/pwa-192x192.png` (`192x192`)
  - `public/pwa-512x512.png` (`512x512`)
  - `public/pwa-maskable-512x512.png` (`512x512` with ~18.75% safe-zone padding)
  - `public/apple-touch-icon.png` (`180x180`)
- **Platform Support & Realistic Constraints**:
  - **Chrome / Edge Desktop & Android**: Full Web App Manifest + Service Worker + `beforeinstallprompt` install button (in Profile menu & Settings -> App & Installation). Note: Inside embedded iframes (such as preview panes), Chromium intentionally suppresses `beforeinstallprompt`; opening the direct URL in a standalone browser tab enables native installation.
  - **iOS / iPadOS Safari**: Configured `apple-mobile-web-app-capable`, `black-translucent` status bar, `apple-mobile-web-app-title="Xoan"`, `180x180` Apple touch icon, and an in-app **Add to Home Screen** step-by-step guide modal (`IOSInstallModal`).
  - **Service Worker Caching**: Workbox precaches static shell (`index.html`, hashed JS/CSS bundles, icons, logo assets) using prompt-based safe updates (`PWAStatusCoordinator`) that never interrupt playback or uploads. All `/v1/*`, `/og/*`, and `*.googleapis.com` requests remain strictly `NetworkOnly`.

## 5. Verification Results (Actual Commands Executed)
- `npm test`: **15/15 passed** (`src/lib/domain/domain.test.ts` + `server/security/crypto.test.ts`).
- `npm run lint`: **Passed** (`tsc --noEmit`, 0 errors).
- `npm run lint:rules`: **Passed** (`eslint firestore.rules`, 0 errors).
- `npm run build` (`compile_applet`): **Succeeded** (`dist/manifest.webmanifest`, `dist/sw.js`, and all icon assets generated).
- `deploy_firebase`: **Deployed** updated `firestore.rules` to project `forward-beaker-kg33w` / database `ai-studio-f7266510-b5ce-4973-a437-06c3a193918f`.
- **Headless Chromium (`playwright-cli`) Verification**:
  - Tested `1440x900`, `390x844`, and `320x568`: zero horizontal overflow, zero broken images, zero console errors on `/invite`, `/admin/login`, `/legal/terms`, `/videos/demo_vid_123` (redirected to `/invite?next=%2Fvideos%2Fdemo_vid_123`), and `?next=//evil.com` (sanitized).
  - Tested production build (`NODE_ENV=production`) in Chromium: `/sw.js` reached `activated` state, offline reload served the shell + Offline Banner cleanly, and online reconnection restored state cleanly.

## 6. Remaining External / Optional Configuration Items
- **Dedicated GCS / Transcoder Buckets (Optional)**: App uses Firebase Storage cleanly when `GCS_RAW_VIDEOS_BUCKET` / `GCS_PROCESSED_VIDEOS_BUCKET` are unset; configure those env vars only if dedicated Cloud Transcoder HLS pipelines are desired.
- **Persistent Secret Env Vars**: Configure `XOAN_INVITATION_PEPPER` and `XOAN_SESSION_SECRET` in runtime secrets if not relying on derived runtime fallbacks across restarts.
- **Shared/Live URL Propagation**: Changes are compiled and verified on Dev and Firestore rules are live; republish/redeploy the Shared Cloud Run service (`ais-pre-...`) from AI Studio when ready to promote this build to the shared URL.
