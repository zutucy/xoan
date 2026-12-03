# XOAN Privacy Policy

**Version:** `1.0.0`  
**Effective Date:** `2026-12-03`  
**Public App Route:** `/legal/privacy`

## 1. Scope of Data Processed
Based strictly on the implemented Firestore schema (`firebase-blueprint.json`) and server endpoints:
- **Account & Profile:** Display name, username, optional bio/avatar URL, playback/privacy preferences, and versioned legal acceptance timestamps (`legalAcceptances`).
- **Authentication & Access:** Firebase Auth UID, HMAC-SHA-256 invitation/recovery digest links, and member/admin role status.
- **Submissions & Interactions:** Video links/uploads, likes, saved videos, Watch Later markers, collections, and pinned videos.
- **Activity & Watch Statistics:** Resume position, progress percentage, verified watch seconds, 24-hour deduplicated qualified views, daily active/watch seconds, monthly milestone records, and optional private search history.
- **Moderation & Audit:** Submitted reports and admin audit trail entries.

XOAN uses zero third-party advertising trackers and does not sell personal data.

## 2. Privacy Isolation & Link Previews
Watch History, Continue Watching, Saved Videos, Collections, Search History, and Daily Statistics are scoped strictly per user via `firestore.rules`. Public/external link previews (`/og/xoan-share.png` and generic `og:*` tags) never expose private video titles, thumbnails, uploader identities, or activity counts.

## 3. India DPDP Act 2023 & Rules 2025 Note
Where operated within India, privacy safeguards align conceptually with the Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 (commencing on a phased schedule starting November 2025 through May 2027). Before any commercial or broader deployment, the platform owner must configure Data Fiduciary contact details, grievance officer routing, and exact statutory retention periods in `docs/LEGAL_CONFIGURATION.md`.

## 4. Controls, Export & Deletion
Inside `/settings`, members can export personal activity as JSON, clear watch or search history, toggle tracking/privacy options, reset personalized recommendations, or permanently delete their account data.
