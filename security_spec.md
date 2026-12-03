# Security Specification — Phase 0 (Payload-First Security TDD)

## 1. Data Invariants
1. **Member-Only Isolation**: Unauthenticated callers cannot read or write any `users`, `videos`, `categories`, `invitations`, `reports`, `auditLogs`, or personal subcollections.
2. **PII Isolation**: User email addresses and recovery notes reside in `/users/{uid}/private/info` and can ONLY be read by the owning user (`request.auth.uid == uid`) or a verified admin.
3. **Two-Admin Cap & Anti-Privilege Escalation**: Normal members can ONLY create `/users/{uid}` with `role == 'member'` and `status == 'active'`. They cannot set `role: 'admin'` or `role: 'owner'` and cannot modify `role` or `status` on update. Only the bootstrapped Owner (`zutucy@gmail.com` via verified email, `password`, or `google.com` provider, or `admins/{uid}` with `role == 'owner'`) can manage the secondary admin record in `/admins/{uid}`.
4. **Ownership Enforcement**: Users can only update or delete `/videos/{videoId}` where `existing().submittedByUserId == request.auth.uid` (excluding protected counters/moderation fields), or if `isAdmin()`.
5. **Personal Subcollection Privacy**: All subcollections under `/users/{uid}/*` (`savedVideos`, `watchHistory`, `collections`, `dailyStats`, `personalRecords`, `notifications`) are strictly restricted to `request.auth.uid == uid`.
6. **Immutable Audit Logs**: `/auditLogs/{logId}` can only be created by verified admins and can NEVER be updated or deleted.
7. **Deterministic Anti-Duplicate IDs**: `videoLikes/{videoId}_{uid}` and `qualifiedViews/{videoId}_{uid}_{dayBucket}` bind the document ID to `request.auth.uid` so one user cannot spoof likes or views for another user.
8. **Size & Type Bounds**: Every string field and array field has strict `.size()` bounds and ID path regex `^[a-zA-Z0-9_\-]+$` to prevent resource poisoning.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Video Read**: Anonymous/unauthenticated `get` on `/videos/vid1` -> DENIED.
2. **Privilege Escalation on Profile Create**: Member creates `/users/{uid}` with `{ role: 'admin', ... }` -> DENIED.
3. **Shadow Field Injection on Profile Update**: Member updates `/users/{uid}` adding `{ isVerified: true }` -> DENIED.
4. **Role Mutation on Profile Update**: Member updates `/users/{uid}` changing `role` from `'member'` to `'owner'` -> DENIED.
5. **Cross-User PII Snooping**: User B attempts `get` on `/users/userA/private/info` -> DENIED.
6. **Cross-User History Snooping**: User B attempts `list` on `/users/userA/watchHistory` -> DENIED.
7. **Cross-User Video Deletion**: User B attempts `delete` on `/videos/vidOwnedByA` -> DENIED.
8. **Fake Like Spoofing**: User B creates `/videoLikes/vid1_userA` with `{ userId: 'userA', videoId: 'vid1' }` -> DENIED.
9. **Spoofed Admin Email**: Untrusted/anonymous token or non-owner email attempting to read `/invitations` -> DENIED.
10. **Secondary Admin Creating Third Admin**: Secondary admin attempts to write `/admins/thirdAdminUid` -> DENIED.
11. **Audit Log Tampering**: Admin attempts `delete` or `update` on `/auditLogs/log1` -> DENIED.
12. **Resource Poisoning / Oversized Tag Array**: User creates `/videos/vid1` with `tags` array of 50 items or 5KB title -> DENIED.
