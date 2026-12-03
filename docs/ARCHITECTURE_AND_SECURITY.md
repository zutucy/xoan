# xoan Architecture, Security & Google Cloud Deployment Guide

## 1. Platform Overview
**xoan** is a private, invitation-only video discovery, sharing, and watching platform built for a small circle of friends. There is no public registration, no public user directory, no advertising, no comments, and no video download feature.

## 2. Core Architecture
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 (`src/`).
- **Backend API**: Express (`server.ts`, `server/routes/v1.ts`) providing SSRF-safe oEmbed parsing, cryptographic 7-digit invitation generation & HMAC-SHA256 digests, file magic-byte verification, qualified-view segment math evaluation, and GCP capability readiness inspection.
- **Database & Authentication**: Firebase Authentication + Cloud Firestore (`firestore.rules`, `firebase-blueprint.json`).
- **Media Pipeline**: Firebase Storage / Google Cloud Storage resumable uploads + optional Google Cloud Transcoder API + Pub/Sub status updates + Cloud CDN signed playback.

## 3. Security Controls
- **Private Access**:
  - Initial Owner Administrator: `zutucy@gmail.com` (requires `email_verified == true` in Firebase Auth to bootstrap `admins/{uid}`).
  - Maximum 2 active administrators enforced in both `src/lib/domain/permissions.ts`, `adminConfig/system`, and `firestore.rules`.
  - Invited members enter with a single-use 7-digit invitation code expiring after 7 minutes; only HMAC-SHA256 digests (`invitations/{codeDigest}`) are persisted.
- **SSRF & Upload Safety**:
  - `server/security/ssrf.ts` blocks private IPv4/IPv6 ranges, localhost, credentials in URLs, non-HTTP schemes, and HTTP redirects.
  - `server/security/crypto.ts` checks real binary magic bytes (`JPEG`, `PNG`, `WebP`, `MP4`, `MOV`, `WebM`).
- **Privacy**:
  - Submitter identity (`submittedByUserId`) is omitted from public UI cards by default while preserved internally for owner editing/deletion and admin moderation.
  - Watch history, Continue Watching, saved lists, collections, and personal analytics reside under `users/{uid}/*` locked strictly to `request.auth.uid == uid`.

## 4. Google Cloud & Firebase Setup Checklist
1. **Firebase Authentication**: Enable **Email/Password** (for administrators) and **Anonymous** (for 7-digit invitation redemption) in Firebase Console -> Authentication -> Sign-in method.
2. **Owner Account**: Visit `/admin/login`, choose **Owner First-Run Setup**, register `zutucy@gmail.com`, and verify your email address.
3. **Optional Media Transcoding (GCP Billing)**: Configure `GCS_RAW_VIDEOS_BUCKET`, `GCS_PROCESSED_VIDEOS_BUCKET`, `GCS_IMAGES_BUCKET`, and `TRANSCODER_PUBSUB_TOPIC` in environment secrets to activate Cloud Transcoder HLS output.
4. **Verification Commands**:
   - `npm test` — Runs unit tests for domain rules and server cryptography.
   - `npm run lint` — TypeScript strict check.
   - `npm run lint:rules` — Firebase Security Rules ESLint validation.
   - `npm run build` — Production Vite bundle.
