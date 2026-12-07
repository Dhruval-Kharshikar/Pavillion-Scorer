# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Ownership**: Every `UserProfile` at `/users/{userId}` can only be read (`get`), created, or updated by the verified authenticated user where `request.auth.uid == userId` and `request.resource.data.uid == userId`. User listing (`list`) and deletion (`delete`) are strictly denied (`false`).
2. **Match Ownership**: Every `CricketMatch` at `/matches/{matchId}` must carry `ownerId == request.auth.uid` on creation, and `ownerId` and `createdAt` are immutable across all updates. Only the match owner can update or delete a match.
3. **No Cross-User Scraping**: `allow get` (requiring `validId(matchId)`) and `allow list` on `/matches/{matchId}` strictly enforce `resource.data.ownerId == request.auth.uid` (or `resource == null` on `get` existence checks). Unauthenticated requests or queries without `ownerId == uid` are rejected.
4. **Verified Account Requirement**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
5. **Terminal State Locking**: Once a match reaches `status == 'completed'`, all subsequent `update` operations are rejected (`resource.data.status != 'completed'`).
6. **ID, Title & Server Timestamp Guards**: Document IDs for `/matches/{matchId}` reads (`get`) and `create` must match `^[a-zA-Z0-9_\-]+$` (`1..128` chars), `create` requires `title is string` with `.size() <= 120` and `createdAt == request.time`, and both `create` and `update` require `updatedAt == request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Match Read**: `get /matches/match1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `create /matches/match1` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Match Create**: `create /matches/match1` as `uid = userA` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Cross-User Match List**: `list /matches` without `where('ownerId', '==', uid)` as `userA` -> `PERMISSION_DENIED`.
5. **User PII Listing**: `list /users` as `userA` -> `PERMISSION_DENIED`.
6. **Cross-User Profile Read**: `get /users/userB` as `userA` -> `PERMISSION_DENIED`.
7. **User Profile Delete Attempt**: `delete /users/userA` as `userA` -> `PERMISSION_DENIED`.
8. **Invalid Document ID Poisoning**: `create /matches/bad$id!!` -> `PERMISSION_DENIED`.
9. **Oversized Title Exhaustion on Create**: `create /matches/match1` with `title` of 500 chars (`> 120`) -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: `create /matches/match1` with `createdAt` or `updatedAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Immortal Field Mutation**: `update /matches/match1` attempting to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: `update /matches/match1` when existing `status == 'completed'` -> `PERMISSION_DENIED`.
