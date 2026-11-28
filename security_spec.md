# Security Specification — UniLife Algeciras

## 1. Data Invariants
1. **Identity & Privilege Isolation**: Every user profile is created with `role == 'client'` and `isBanned == false`. Only the bootstrapped Moderator (`aharonroman@gmail.com` with `email_verified == true`) or an existing moderator in `/admins/{uid}` can grant or revoke moderator privileges or ban users.
2. **PII Isolation**: Email addresses, WhatsApp phone numbers, and Instagram handles are stored strictly in `/users/{userId}/private/info` (owner or moderator read-only) and `/housing/{housingId}/contact/details` (verified authenticated users only).
3. **Immutable Ownership & Timestamps**: Document `userId` and `createdAt` (`request.time` on create) are strictly immutable after creation.
4. **Relational Integrity**:
   - A `review` or `note` cannot be created unless its referenced `subjectId` exists in `/subjects/{subjectId}`.
   - Liking/unliking a `note` requires an atomic batch update on `notes/{noteId}.likesCount` verified with `existsAfter` / `!existsAfter` on `notes/{noteId}/likes/{uid}`.
   - Joining/leaving a `meetup` requires an atomic batch update on `meetups/{meetupId}.attendeesCount` verified with `existsAfter` / `!existsAfter` on `meetups/{meetupId}/attendees/{uid}`, bounded by `attendeesCount <= maxSpots`.
5. **Bounded Arrays & Strings**: Every string has explicit `.size()` bounds; every array (`degrees`, `tags`, `habits.otros`) has `.size() <= MAX` and element-type validation.
6. **Zero Blankets & Query Enforcement**: Every `allow list` rule evaluates `resource.data` directly (no `get()`/`exists()` inside `allow list` and no blanket `allow read: if isSignedIn()`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Privilege Escalation on Signup**: Client creates `/users/{uid}` with `role: "moderator"` instead of `"client"`.
2. **Profile Role Tampering**: Client updates `/users/{uid}` changing `role` to `"moderator"` or `isBanned` to `false`.
3. **Email Spoofing Admin Bypass**: Attacker authenticates with `email: "aharonroman@gmail.com"` where `email_verified == false` and attempts to delete another user's listing.
4. **UID Spoofing on Housing Create**: Client creates `/housing/h-evil` with `userId: "other-student-uid"`.
5. **Shadow Field Injection (Ghost Field)**: Client updates `/housing/h-1` adding `"isVerified": true` or `"extraAdminFlag": 1`.
6. **ID Poisoning**: Client writes `/housing/` with a 250-char document ID containing spaces or `$` characters.
7. **Orphaned Review Injection**: Client creates `/reviews/rev-orphan` pointing to non-existent `subjectId: "fake-subject-999"`.
8. **Like Counter Inflation**: Client updates `/notes/note-1` incrementing `likesCount` by `+50` without creating `/notes/note-1/likes/{uid}` in the same batch.
9. **Meetup Overbooking**: Client joins `/meetups/meet-1` pushing `attendeesCount` past `maxSpots`.
10. **PII Scraping**: Unauthenticated visitor or non-owner attempts `get` on `/users/{otherUid}/private/info` or `/housing/h-1/contact/details`.
11. **Terminal Report Tampering**: Client updates `/reports/rep-1` changing `status` from `"pending"` to `"dismissed"`.
12. **Client Timestamp Forgery**: Client creates `/housing/h-future` with a backdated or future `createdAt` not equal to `request.time`.
