# MINDHAVEN Security Specification

## 1. Data Invariants
1. Every document in `/userPreferences/{userId}` can only be read or written by the authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. Every string field is strictly bounded in length (`uid <= 128`, `email <= 200`), and `uid` matches `^[a-zA-Z0-9_\-]+$`.
3. `updatedAt` must always equal `request.time` on both create and update.
4. No unverified or anonymous user may write to any Firestore document.
5. Backend SQLite database enforces strict `organisation_id` tenant isolation and separates `complaint_identity_vault` from `complaints` so anonymous complaints never expose reporter identity in HR/Investigator/Counsellor queries or logs.

## 2. Adversarial Verification Payloads ("Dirty Dozen")
1. Unauthenticated read of `/userPreferences/user1` -> `PERMISSION_DENIED`
2. Unauthenticated write to `/userPreferences/user1` -> `PERMISSION_DENIED`
3. Cross-user read by `user2` on `/userPreferences/user1` -> `PERMISSION_DENIED`
4. Cross-user write by `user2` on `/userPreferences/user1` -> `PERMISSION_DENIED`
5. Identity spoofing (`uid: "otherUser"`) on `/userPreferences/user1` -> `PERMISSION_DENIED`
6. Unverified email (`email_verified: false`) writing `/userPreferences/user1` -> `PERMISSION_DENIED`
7. Oversized `userId` path parameter (>128 chars) -> `PERMISSION_DENIED`
8. Invalid character in `userId` (`user1/../admin`) -> `PERMISSION_DENIED`
9. Shadow field injection (`isAdmin: true`) in payload -> `PERMISSION_DENIED`
10. Client-forged `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`
11. Invalid `compactMode` type (`"yes"` instead of boolean) -> `PERMISSION_DENIED`
12. Collection list query on `/userPreferences` -> `PERMISSION_DENIED`
