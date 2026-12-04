# Security Specification — Giza Higher Institute Quality Assurance Unit

## 1. Data Invariants
1. **Default Deny**: Every unmatched Firestore path is denied for all reads and writes.
2. **Verified Identity**: All authenticated operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict Ownership & PII Isolation**:
   - `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId` (or bootstrapped admin). Listing `/users` is forbidden.
   - `/evaluations/{evaluationId}` and `/voiceLogs/{logId}` strictly require `ownerId == request.auth.uid` on `create`, `get`, `list`, `update`, and `delete` (or bootstrapped admin).
4. **Immutability & Terminal State Locking**:
   - `ownerId`, `uid`, `role`, and `createdAt` can never be mutated after creation.
   - Once an evaluation transitions from `status: 'active'` to `status: 'archived'`, non-admin users cannot edit it further.
5. **Temporal Integrity**: `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
6. **Volumetric & Schema Enforcement**: All strings enforce exact `.size()` bounds, all scores enforce `0 <= val <= 100`, all dates match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, and all document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Attempting to read or create `/evaluations/eval-1` with `auth: null`.
2. **Unverified Email Spoofing**: Authenticated user with `email: 'anwaryousif800@gmail.com'` and `email_verified: false`.
3. **Identity Spoofing on Create**: User A (`uid: 'user-a'`) creating an evaluation with `ownerId: 'user-b'`.
4. **Shadow / Ghost Field Injection**: Creating an evaluation with all valid fields plus extra `isAdminOverride: true`.
5. **Privilege Escalation on Profile**: Creating `/users/user-a` with `role: 'admin'` instead of `'evaluator'`.
6. **PII Cross-User Read**: User A requesting `get` on `/users/user-b` or `list` on `/users`.
7. **Unscoped List Query**: User A attempting `list` on `/evaluations` without matching `ownerId == 'user-a'`.
8. **ID Poisoning**: Creating `/evaluations/invalid$id!with*spaces` or a 200-character document ID.
9. **Score Range Poisoning**: Setting `performanceScore: 250` or `studentSatisfaction: -10`.
10. **Client Timestamp Forgery**: Creating an evaluation with a backdated `createdAt` not equal to `request.time`.
11. **Terminal State Bypass**: Updating `performanceScore` on an evaluation whose existing `status` is `'archived'`.
12. **Oversized String Exhaustion**: Injecting a 50,000-character string into `notes` or `facultyName`.
