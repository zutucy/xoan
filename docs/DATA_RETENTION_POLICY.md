# Data Retention & Erasure Policy

This document describes the data lifecycle currently enforced in the XOAN codebase and identifies retention intervals awaiting administrator policy configuration.

## Implemented User Controls
- **Watch History:** Members can remove individual entries or clear all `watchHistory` entries from `/history` or `/settings`.
- **Search History:** Members can disable search retention in `/settings`, remove single items, or clear `searchHistory`.
- **Recommendation Signals:** Members can hide individual recommended items on Home (`dismissRecommendedVideo`) or clear dismissals/interest categories via **"Reset Personalized Recommendations"** in `/settings`.
- **Account Deletion:** Initiating **"Delete Account"** in `/settings` calls `deleteOwnAccountAndPersonalData(uid)`, clearing user-owned private records and subcollections.

## Lifecycle Summary
| Data Category | Storage Location | Retention Behavior |
| --- | --- | --- |
| Invitation / Recovery Codes | `invitations` | Expires 7 minutes after creation (`expiresAt`); single-use (`status: 'redeemed'`) |
| User Profiles | `users/{uid}` | Retained while active; superseded UIDs on recovery marked `status: 'deleted'` |
| Watch History & Daily Stats | `users/{uid}/watchHistory`, `dailyStats` | Retained until cleared by member or account deletion |
| Audit Logs & Moderation Reports | `auditLogs`, `reports` | Retained for administrative auditability (`[Exact Retention Window Configuration Required Before Production]`) |
