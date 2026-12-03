# Legal Configuration Checklist (Pre-Production)

To ensure honesty and legal accuracy, XOAN intentionally avoids fabricating operator names, email addresses, registered offices, or unconfigured retention windows. Before opening XOAN beyond an internal test circle, configure the following items:

| Field | Current Status | Where to Update |
| --- | --- | --- |
| Operator / Legal Entity Name | `[Configuration Required Before Production]` | `src/lib/legal/legalContent.ts`, `COPYRIGHT_NOTICE.md`, `LICENSE` |
| Legal / Privacy / Grievance Contact Email | `[Configuration Required Before Production]` | `src/lib/legal/legalContent.ts` |
| Copyright Takedown Contact Email | `[Configuration Required Before Production]` | `src/lib/legal/legalContent.ts`, `docs/COPYRIGHT_AND_CONTENT_POLICY.md` |
| Governing Jurisdiction / City Venue | `[Configuration Required Before Production]` | `src/lib/legal/legalContent.ts`, `docs/TERMS_OF_SERVICE.md` |
| Exact Deleted-Account & Audit Retention Schedule | Active lifecycle + manual cleanup | `docs/DATA_RETENTION_POLICY.md`, Firestore TTL / cleanup job |
| Optional GCS Upload & Cloud Transcoder Project Keys | Configured if media upload enabled | `.env` / server environment variables |
