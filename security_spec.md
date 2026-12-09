# Security Specification — Raihan WiFi Zone Firestore Rules

## 1. Data Invariants
1. Every user profile `/users/{userId}` can only be read/written by that authenticated verified owner (`request.auth.uid == userId`) or a verified Super Admin.
2. Users cannot self-assign `role: 'admin'` or modify `role` or `status` on their own profile.
3. All operator subcollections (`routers`, `vouchers`, `wifiPackages`, `payments`, `telegramConfig`) enforce `ownerUid == userId == request.auth.uid` and verify parent user existence.
4. `createdAt` and `updatedAt` timestamps must equal `request.time`.
5. Payment submissions cannot be created with `status: 'approved'` by an operator; only `status: 'pending'` is permitted on creation, and terminal states (`approved`, `rejected`) are immutable except by Super Admin.
6. No ghost/shadow fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. Dirty Dozen Attack Vectors Tested
1. Unauthenticated read/write to `/users/usr1` -> DENIED
2. Unverified email (`email_verified: false`) writing `/users/usr1` -> DENIED
3. Self-escalating `role: 'admin'` during profile creation -> DENIED
4. Cross-tenant read/list on `/users/otherUid/routers` -> DENIED
5. Shadow field injection (`isVerified: true`) on router creation -> DENIED
6. Overlong `deviceToken` (>64 chars) or invalid document ID -> DENIED
7. Spoofed `createdAt` timestamp not equal to `request.time` -> DENIED
8. Operator creating payment with `status: 'approved'` -> DENIED
9. Operator updating payment `status` from `pending` to `approved` -> DENIED
10. Operator modifying `ownerUid` on an existing voucher -> DENIED
11. Unauthenticated admin check via spoofed email with `email_verified: false` -> DENIED
12. Accessing `/users/usr1/telegramConfig/default` from another signed-in UID -> DENIED
