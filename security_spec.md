# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Ownership**: Every `UserProfile` at `/users/{userId}` can only be read (`get`), created, or updated by the verified authenticated user where `request.auth.uid == userId` and `request.resource.data.uid == userId`. User listing (`list`) and deletion (`delete`) are strictly denied (`false`).
2. **Match Ownership**: Every `CricketMatch` at `/matches/{matchId}` must carry `ownerId == request.auth.uid` on creation, and `ownerId` and `createdAt` are immutable across all updates. Only the match owner can update or delete a match.
3. **Scoped Public Live Sharing**: Unauthenticated or non-owner `get` on `/matches/{matchId}` is allowed **only** when `validId(matchId)` holds, the document exists (`resource != null`), and the owner explicitly set `resource.data.isShared == true`. Private matches (`isShared != true`) and non-existent match IDs return `PERMISSION_DENIED` to non-owners.
4. **No Cross-User Scraping**: `allow list` on `/matches/{matchId}` strictly enforces `signedIn() && resource.data.ownerId == request.auth.uid`. Unauthenticated users and cross-user queries without `ownerId == uid` are always rejected, even when shared matches exist.
5. **Verified Account Requirement**: All writes, profile reads, private match reads, and `list` queries require `request.auth != null` and `request.auth.token.email_verified == true`.
6. **Terminal State Locking**: Once a match reaches `status == 'completed'`, all scoring/content updates are rejected; the owner may only toggle `isShared` (affecting only `['isShared', 'updatedAt']` with a boolean `isShared`).
7. **ID, Title & Server Timestamp Guards**: Document IDs for `/matches/{matchId}` single-doc operations must match `^[a-zA-Z0-9_\-]+$` (`1..128` chars), `create` requires `title is string` with `.size() <= 120` and `createdAt == request.time`, and both `create` and `update` require `updatedAt == request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Private Match Read**: `get /matches/private_match` (`isShared != true`) with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `create /matches/match1` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Match Create**: `create /matches/match1` as `uid = userA` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Cross-User Match List**: `list /matches` without `where('ownerId', '==', uid)` as `userA` or `auth = null` -> `PERMISSION_DENIED`.
5. **Spectator Write Attempt on Shared Match**: `update /matches/shared_match` (`isShared: true`) with `auth = null` or `uid = userB` -> `PERMISSION_DENIED`.
6. **Cross-User Profile Read**: `get /users/userB` as `userA` -> `PERMISSION_DENIED`.
7. **User Profile Delete Attempt**: `delete /users/userA` as `userA` -> `PERMISSION_DENIED`.
8. **Invalid Document ID Poisoning**: `create /matches/bad$id!!` -> `PERMISSION_DENIED`.
9. **Oversized Title Exhaustion on Create**: `create /matches/match1` with `title` of 500 chars (`> 120`) -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: `create /matches/match1` with `createdAt` or `updatedAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Immortal Field Mutation**: `update /matches/match1` attempting to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
12. **Terminal State Scoring Bypass**: `update /matches/match_completed` attempting to change `status`, `innings1`, `innings2`, or `resultText` -> `PERMISSION_DENIED`.
