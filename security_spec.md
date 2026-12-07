# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Ownership**: Every `UserProfile` at `/users/{userId}` can only be read (`get`), created, or updated by the verified authenticated user whose `request.auth.uid == userId`. User listing (`list`) is strictly denied to prevent PII enumeration.
2. **Match Ownership**: Every `CricketMatch` at `/matches/{matchId}` must carry `ownerId == request.auth.uid` on creation, and `ownerId` and `createdAt` are immutable across all updates.
3. **No Cross-User Scraping**: `allow get` and `allow list` on `/matches/{matchId}` strictly enforce `resource.data.ownerId == request.auth.uid`. Unauthenticated requests or queries without `ownerId == uid` are rejected.
4. **Verified Account Requirement**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
5. **Terminal State Locking**: Once a match reaches `status == 'completed'`, all subsequent `update` operations are rejected (`existing().status != 'completed'`).
6. **Strict Schema & Bounds**: All strings enforce `.size()` bounds, all IDs match `^[a-zA-Z0-9_\-]+$`, all timestamps equal `request.time`, and all arrays (`batters`, `bowlers`, `fallOfWickets`, `balls`) enforce explicit upper bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Match Read**: `get /matches/match1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `create /matches/match1` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Match Create**: `create /matches/match1` as `uid = userA` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Cross-User Match List**: `list /matches` without `where('ownerId', '==', uid)` as `userA` -> `PERMISSION_DENIED`.
5. **User PII Listing**: `list /users` as `userA` -> `PERMISSION_DENIED`.
6. **Cross-User Profile Read**: `get /users/userB` as `userA` -> `PERMISSION_DENIED`.
7. **Shadow / Ghost Field Injection**: `create /matches/match1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
8. **Invalid Document ID Poisoning**: `create /matches/bad$id!!` -> `PERMISSION_DENIED`.
9. **Oversized String Exhaustion**: `create /matches/match1` with `title` of 500 chars (`> 120`) -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: `create /matches/match1` with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Immortal Field Mutation**: `update /matches/match1` attempting to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: `update /matches/match1` when existing `status == 'completed'` -> `PERMISSION_DENIED`.
