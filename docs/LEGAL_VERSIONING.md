# Legal Versioning & Acceptance Audit Guide

## Overview
Legal policies (`terms`, `privacy`, `copyright`) are versioned both in static frontend definitions (`src/lib/legal/legalContent.ts`) and optionally mirrored into Firestore's `legalDocuments/{docType}` collection via `syncLegalDocumentsRegistry()`.

## Member Consent Records
- On `/profile-setup`, new invited members must actively check two **un-checked** checkboxes confirming they read the Terms of Service and Privacy Policy (`target="_blank" rel="noopener noreferrer"`).
- Upon account creation, `recordLegalAcceptances(uid, LEGAL_VERSION)` writes immutable records under `legalAcceptances/{uid}_{docType}_{version}`.
- `firestore.rules` permits public reads on `legalDocuments` (only for `terms`, `privacy`, `copyright`), admin-only writes on `legalDocuments`, and append-only user creation + owner/admin reads on `legalAcceptances`.

## Publishing a Policy Update
1. Update the sections and bump `LEGAL_VERSION` and `LEGAL_EFFECTIVE_DATE` in `src/lib/legal/legalContent.ts` and the corresponding Markdown docs under `docs/`.
2. Sync the updated version metadata into `legalDocuments/{docType}` as an administrator.
3. Preserve older acceptance records in `legalAcceptances` for historical audit integrity.
