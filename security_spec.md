# Security Specification — Single-Institution Melad Festival Platform

## 1. Data Invariants
1. **Primary Admin Authority**: Only verified users matching the bootstrapped primary admin email (`hidayathussibiyanmadarasayenmo@gmail.com`) or listed in `/admins/{uid}` may alter institution settings, teams, categories, programs, schedules, results, or finance records.
2. **No Self-Assigned Roles**: No user may create or modify `/admins/{uid}` unless they are already a `super_admin` (either the bootstrapped primary super admin `hidayathussibiyanmadarasayenmo@gmail.com` or an `/admins/{uid}` record with `role == 'super_admin'`). Standard accepted `admin` accounts cannot add, promote, or remove admins/super admins, nor approve `/adminRequests`.
3. **Admin Request Isolation & Integrity**: Any verified Google user may create or resubmit their own `/adminRequests/{uid}` with `status: 'pending'` and `assignedRole: 'none'`. Only `isSuperAdmin()` may list all requests or approve/reject them.
4. **Public Data Hygiene & PII Isolation**: Public read access (`teams`, `categories`, `programs`, `schedules`, `settings/institution`, `logos`, and `results` where `published == true`) contains zero phone numbers, email addresses, or private student contact records. `students` and `financeRecords` are strictly closed to unauthenticated reads.
5. **Immutable Ownership & Temporal Integrity**: `createdBy` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
6. **Strict Key & Size Boundaries**: Every write validates required/allowed keys (`hasAll` + `hasOnly`), string `.size()` bounds, numeric bounds, optional fields (`team.code`), image URI allowlists (`https?://` or raster `data:image/(png|jpeg|jpg|webp|gif);base64,...` blocking SVG scripts), and `^[a-zA-Z0-9_\-]+$` document IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Settings Tamper**: Anonymous `update` on `/settings/institution` changing `firstPlacePoints` -> MUST return `PERMISSION_DENIED`.
2. **Email Spoof Without Verification**: Signed-in user with `email == hidayathussibiyanmadarasayenmo@gmail.com` and `email_verified == false` attempting `create` on `/teams/t1` -> MUST return `PERMISSION_DENIED`.
3. **Self-Promotion to Admin**: Non-super-admin authenticated user writing `/admins/<own_uid>` -> MUST return `PERMISSION_DENIED`.
4. **Standard Admin Adding or Deleting Admins**: Standard `admin` attempting to create, promote, or delete `/admins/{otherUid}` -> MUST return `PERMISSION_DENIED`.
5. **Primary Super Admin Deletion Attempt**: Any user attempting to delete or demote `hidayathussibiyanmadarasayenmo@gmail.com` -> MUST return `PERMISSION_DENIED`.
6. **Admin Request Self-Approval**: Authenticated requester attempting to write `/adminRequests/<own_uid>` with `status: 'approved'` -> MUST return `PERMISSION_DENIED`.
7. **Shadow Field Injection on Team**: Admin or attacker writing `/teams/t1` with extra ghost field `isSuperVerified: true` -> MUST return `PERMISSION_DENIED`.
8. **Unpublished Result Scraping**: Unauthenticated `list` on `/results` without `where('published', '==', true)` -> MUST return `PERMISSION_DENIED`.
9. **Student PII Leak**: Unauthenticated `get` or `list` on `/students` -> MUST return `PERMISSION_DENIED`.
10. **Finance Ledger Unauthorized Read**: Unauthenticated user reading `/financeRecords` -> MUST return `PERMISSION_DENIED`.
11. **ID Poisoning**: Creating `/teams/<150-char-invalid-id!@#>` -> MUST return `PERMISSION_DENIED`.
12. **Immutable Timestamp Backdating**: Admin creating `/financeRecords/f1` with client-forged `createdAt` != `request.time` -> MUST return `PERMISSION_DENIED`.
13. **Unsafe SVG / Unauthenticated Logo Injection**: Unauthenticated write on `/logos/l1` or `data:image/svg+xml` payload on `/logos/l1` -> MUST return `PERMISSION_DENIED`.
