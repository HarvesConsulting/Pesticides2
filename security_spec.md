# Security Specification — Agro-Advisor AI Firestore Database

## 1. Data Invariants
1. Every document ID (`planId`, `ruleId`, `mappingId`) in `/protection_plans`, `/compatibility_rules`, and `/product_formulations` MUST match `^[a-zA-Z0-9_\-]+$` (1–128 chars).
2. Unauthenticated or unverified users (`request.auth == null` or `email_verified != true`) CANNOT read, list, create, update, or delete any document in any collection.
3. Every record MUST belong to an owner (`ownerId == request.auth.uid`) and `ownerId` is immutable after creation.
4. `list` queries MUST explicitly enforce `resource.data.ownerId == request.auth.uid` on the server so no client can scrape other users' plans, compatibility rules, or product formulations.
5. `createdAt` and `updatedAt` MUST equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` MUST equal `request.time` on update.
6. All strings (`cropType`, `fieldName`, `hybridName`, `sowingDate`, `areaUnit`, `plotType`, `itemA`, `itemB`, `note`, `productName`, `formulation`) MUST have bounded `.size()` checks and enum/regex checks matching `firebase-blueprint.json`.
7. CompatibilityRule `ruleType` MUST be `'formulation'` or `'active_ingredient'`; `status` MUST be `'incompatible'`, `'conditional'`, or `'compatible'`.
8. Unknown / shadow fields are strictly blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update across all three collections.

## 2. Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write**: `auth = null` reading or writing `/compatibility_rules/r1` or `/product_formulations/pf1`.
2. **Unverified email write**: `auth = { uid: 'u1', token: { email_verified: false } }` creating a rule or formulation mapping.
3. **Identity spoofing on create**: `auth = { uid: 'u1', token: { email_verified: true } }` creating `/compatibility_rules/r1` with `ownerId: 'u2'`.
4. **Cross-user read (`get`)**: `u2` reading `u1`'s `/protection_plans/p1`, `/compatibility_rules/r1`, or `/product_formulations/pf1`.
5. **Blanket `list` without owner filter**: `u1` querying `/compatibility_rules` or `/product_formulations` without `where('ownerId', '==', 'u1')`.
6. **Cross-user `update` / `delete`**: `u2` updating or deleting `u1`'s rule or formulation mapping.
7. **Owner hijacking on update**: `u1` updating `ownerId` to `'u2'` on any document.
8. **Shadow/ghost field injection**: `u1` creating or updating a rule with `{ isGlobal: true }` or `{ isAdmin: true }`.
9. **Resource poisoning (oversized ID)**: `ruleId = 'a'.repeat(500)` or `mappingId = '../etc'`.
10. **Enum/size poisoning**: `ruleType = 'arbitrary'`, `status = 'banned'`, `itemA = ''` or `itemA.size() > 160`, `note.size() > 400`, `formulation.size() > 40`.
11. **Timestamp tampering**: `createdAt` or `updatedAt` set to a client-provided Date instead of `request.time`, or modifying `createdAt` on update.
12. **Malformed ProtectionPlan array/bounds**: `area <= 0`, `sowingDate = 'not-a-date'`, `plan = []`, or `plan[0]` not a map.
