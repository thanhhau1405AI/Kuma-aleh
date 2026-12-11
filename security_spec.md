# Security Specification — Kumo Atelier Firestore Rules

## 1. Data Invariants
1. **Master Source of Truth**: Every workspace subcollection (`tasks`, `references`, `activities`, `members`) derives authorization strictly from `exists(/databases/$(database)/documents/workspaces/$(workspaceId)/members/$(request.auth.uid))`. Removing a member doc immediately revokes access to all subcollections.
2. **PII Isolation**: User email addresses reside exclusively in `/users/{userId}` with `allow read, write: if isVerifiedOwner(userId)`. Team member documents under `/workspaces/{workspaceId}/members/{memberUid}` contain zero PII (no email, phone, or address).
3. **Atomic Workspace Creation**: Creating `/workspaces/{workspaceId}` requires `existsAfter(/databases/$(database)/documents/workspaces/$(workspaceId)/members/$(request.auth.uid))` so no workspace can be created orphaned without an owner membership.
4. **Verified Identity & Immutability**: All read/write operations require verified Google auth (`request.auth != null && request.auth.token.email_verified == true`). Ownership/creator fields (`ownerId`, `createdBy`, `uploadedBy`, `actorUid`, `workspaceId`, `createdAt`) are immutable after creation, and `createdAt`/`updatedAt` strictly equal `request.time`.
5. **Terminal State Locking**: Once a task transitions to `status == 'archived'`, only the workspace owner can modify it; standard team members cannot mutate archived tasks.
6. **Bounded Arrays & Volumetric Limits**: Every string field enforces strict `.size()` limits; `checklist` is strictly bounded to `<= 20` items with element shape validation; every document ID enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) on single-document operations.
7. **No Blanket List / Invite Enumeration**: `/invites/{inviteCode}` forbids `list` (`allow list: if false`) and only permits exact `get` by valid 6–12 character uppercase alphanumeric invite code.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempts to read or create `/users/{uid}`.
2. **Cross-User PII Leak**: User B attempts `get` on `/users/userA`.
3. **Shadow Field Injection on Task Create**: Authenticated member submits valid task payload plus `"isAdmin": true` ghost field.
4. **Orphaned Workspace Creation**: User creates `/workspaces/ws1` without atomically creating `/workspaces/ws1/members/{uid}`.
5. **Forged Invite Join**: Non-member creates `/workspaces/ws1/members/attacker` with wrong `inviteCode` or `role: "owner"`.
6. **Self-Role Escalation**: Team member with `role: "member"` attempts to update their own `/workspaces/ws1/members/{uid}` to `role: "owner"`.
7. **Cross-Workspace Task Injection**: Member of `ws1` creates a task under `/workspaces/ws2/tasks/t1` where they are not a member.
8. **ID Poisoning**: Member attempts to create `/workspaces/ws1/tasks/../../etc/passwd` or a 300-character document ID.
9. **Client Timestamp Forgery**: Member creates a task with backdated `createdAt` instead of `serverTimestamp()`.
10. **Unbounded Checklist Array Attack**: Member submits `checklist` with 25 items (> 20 max) or invalid element type.
11. **Value Poisoning on Update**: Member updates whitelisted key `status` to `"hacked_status"` or `notes` to a 5,000-character string.
12. **Terminal State Violation & Activity Tampering**: Non-owner member updates a task whose `status` is `'archived'`, or attempts to update/delete an entry in `/workspaces/ws1/activities/{id}`.
