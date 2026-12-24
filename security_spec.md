# Security Specification & Payload-First TDD

## 1. Data Invariants
1. Every document path ID (`adminUid`, `userId`, `eventId`, `reportId`, `configId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
2. Only verified Firebase Auth accounts (`request.auth != null && request.auth.token.email_verified == true`) may interact with any collection.
3. Administrator privileges are granted only when `request.auth.token.email_verified == true` and the email matches an allowlisted owner (`bhoomibhardwaj835@gmail.com` or `growwhite786@gmail.com`) or an existing `/admins/{request.auth.uid}` document exists.
4. No collection permits blanket reads (`allow read: if isSignedIn()` is forbidden). PII in `/registeredUsers` is strictly restricted to verified admins or the matching `ownerUid`.
5. `/activityLogs` are append-only immutable audit logs; updates and deletes are denied to prevent tampering.
6. All `createdAt` and `updatedAt` fields must equal `request.time` on write, and `createdAt` and `ownerUid` are immutable on update.
7. Every create checks both `hasAll` and `hasOnly` to block shadow/ghost fields. Every update verifies `isValid[Entity](incoming())` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/registeredUsers/u1`** — missing `request.auth`.
2. **Email spoof on `/admins/spoof1`** — `email: "growwhite786@gmail.com"` with `email_verified: false`.
3. **Self-assigned admin escalation on `/admins/attacker1`** — non-admin user creating own admin document.
4. **Shadow field injection on `/registeredUsers/u2`** — valid payload plus `isVerified: true`.
5. **Identity spoofing on `/registeredUsers/u3`** — `ownerUid: "other-uid"` not matching `request.auth.uid`.
6. **ID poisoning on `/activityLogs/<150-char-invalid$id>`** — fails `isValidId()`.
7. **Audit log tampering on `/activityLogs/evt1`** — attempting `update` or `delete` on immutable log.
8. **Value poisoning on `/emailReports/rep1`** — `summary` string exceeding 2000 characters.
9. **Client timestamp forgery on `/emailReports/rep2`** — `createdAt` set to arbitrary past timestamp instead of `request.time`.
10. **Blanket query scraping on `/registeredUsers`** — non-admin running unfiltered `list`.
11. **Terminal state override on `/emailReports/rep3`** — non-admin attempting to rewrite `deliveryStatus` after `sent`.
12. **Unauthorized config change on `/portalConfig/default`** — non-admin updating `reportRecipientEmail`.

## 3. Rules Verification Checklist
- Default-deny catch-all at top of `match /databases/{database}/documents`.
- Zero `incoming()` / `request.resource` usage in `allow read` or `allow delete`.
- Every `is string` check includes an explicit `.size()` bound.
- ESLint `@firebase/eslint-plugin-security-rules` clean with zero errors.
