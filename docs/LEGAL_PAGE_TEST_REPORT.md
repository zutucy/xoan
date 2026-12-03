# Legal Pages & Link Preview Verification Report

**Run Date:** `2026-12-03`  
**Verified Locally On:** `http://localhost:3000` (Headless Chromium via `playwright-cli` + `curl`)

## Public Route Verification (Unauthenticated)
- `/legal/terms`: Rendered full Terms of Service (`v1.0.0`, Effective `2026-12-03`) without redirecting to `/invite`. Sticky Table of Contents, switcher tabs, Print/Save PDF button, and explicit Operator Configuration Notice verified.
- `/legal/privacy`: Rendered Privacy Policy covering implemented Firestore schema data, per-user isolation, India DPDP Act 2023 / DPDP Rules 2025 phased context note, and `/settings` user controls without session sign-in.
- `/legal/copyright`: Rendered Copyright & Content Policy with reporting flow note without session sign-in.
- `/invite` (Desktop `1440x900`) & `/admin/login` (Mobile `390x844`): Footer links (`Terms`, `Privacy`, `Copyright`) verified in accessible DOM snapshots with `Errors: 0, Warnings: 0` in browser console.

## Open Graph & Robot Metadata Verification
- `GET http://localhost:3000/videos/demo123`: Returned `<meta name="robots" content="noindex, nofollow" />`, `og:site_name="xoan"`, `og:title="xoan — A private place for videos."`, `og:description="Discover, share and watch interesting videos in your private circle."`, `og:image=".../og/xoan-share.png"` (`1200x630`), and `og:url`. No private video titles, thumbnails, or member details appeared.
- `GET http://localhost:3000/og/xoan-share.png`: Returned `HTTP/1.1 200 OK` (`94,121` bytes), visually inspected at `1200x630`.
- *Scope note:* External social crawler fetches (WhatsApp/Telegram production CDN servers) cannot be verified against a local container origin without public deployment.

## Onboarding & Rules Checks
- `/profile-setup` requires two un-checked checkboxes (Terms of Service and Privacy Policy) and writes `legalAcceptances/{uid}_{docType}_{version}`.
- `firestore.rules` passed `npx eslint firestore.rules` and was deployed via `DeployRules`.
