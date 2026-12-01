# Security Specification — Agro-Advisor AI Firestore Database

## 1. Data Invariants
1. Every document ID (`planId`, `ruleId`, `mappingId`, `limitId`, `templateId`, `priceId`, `productId`) in `/protection_plans`, `/compatibility_rules`, `/product_formulations`, `/product_rotation_limits`, `/protection_templates`, `/product_prices`, and `/custom_products` MUST match `^[a-zA-Z0-9_\-]+$` (1–128 chars).
2. Unauthenticated or unverified users (`request.auth == null` or `email_verified != true`) CANNOT read, list, create, update, or delete any document in any collection.
3. Every record MUST belong to an owner (`ownerId == request.auth.uid`) and `ownerId` is immutable after creation.
4. `list` queries MUST explicitly enforce `resource.data.ownerId == request.auth.uid` on the server so no client can scrape other users' plans, templates, compatibility rules, product formulations, rotation limits, product prices, or custom products.
5. `createdAt` and `updatedAt` MUST equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` MUST equal `request.time` on update.
6. All strings (`cropType`, `fieldName`, `hybridName`, `sowingDate`, `areaUnit`, `plotType`, `templateName`, `description`, `itemA`, `itemB`, `note`, `productName`, `formulation`, `activeIngredient`, `sourceName`, `sourceUrl`, `matchedTitle`) MUST have bounded `.size()` checks and enum/regex checks matching `firebase-blueprint.json`.
7. CompatibilityRule `ruleType` MUST be `'formulation'` or `'active_ingredient'`; `status` MUST be `'incompatible'`, `'conditional'`, or `'compatible'`.
8. ProductRotationLimit `maxApplications` MUST be an integer in range `[1, 50]`.
9. ProductPrice `price` MUST be `> 0` and `<= 10000000`, `packAmount` MUST be `> 0` and `<= 10000`, `currency` in `['UAH', 'USD', 'EUR']`, `packUnit` in `['л', 'кг', 'г', 'мл']`, `sourceType` in `['manual', 'parsed']`, and optional `sourceUrl` MUST start with `https://`.
10. CustomProduct `productType` MUST be in `['fungicide', 'insecticide', 'herbicide']`, `crops` MUST be a non-empty list of 1–20 crop strings, `sourceType` in `['manual', 'parsed']`, and optional `sourceUrl` MUST start with `https://`.
11. Unknown / shadow fields are strictly blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update across all collections including `/operational_plans`.
12. Locked ProtectionPlans (`isLocked == true`) CANNOT be deleted (`allow delete` requires `!('isLocked' in existing()) || existing().isLocked == false`).
13. OperationalPlan `basePlanId` MUST be a valid ID and is immutable after creation (`incoming().basePlanId == existing().basePlanId`); `basePlanSnapshot` and `plan` MUST be non-empty lists (1–60 maps).
14. ProcurementRequest documents in `/procurement_requests/{requestId}` MUST belong to `request.auth.uid`, enforce valid `fieldName`, `cropType`, `plotType`, `area > 0`, `scheduledDate`, bounded `items` (1–20 maps), start with `status == 'pending'`, and enforce terminal state locking once `status` becomes `'received'` or `'cancelled'`.

## 2. Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read/write**: `auth = null` reading or writing `/compatibility_rules/r1`, `/product_formulations/pf1`, `/product_rotation_limits/prl1`, `/protection_templates/tpl1`, `/product_prices/p1`, `/custom_products/cp1`, `/operational_plans/op1`, or `/procurement_requests/pr1`.
2. **Unverified email write**: `auth = { uid: 'u1', token: { email_verified: false } }` creating a rule, template, formulation mapping, rotation limit, product price, custom product, operational plan, or procurement request.
3. **Identity spoofing on create**: `auth = { uid: 'u1', token: { email_verified: true } }` creating `/product_rotation_limits/prl1`, `/protection_templates/tpl1`, `/product_prices/p1`, `/custom_products/cp1`, `/operational_plans/op1`, or `/procurement_requests/pr1` with `ownerId: 'u2'`.
4. **Cross-user read (`get`)**: `u2` reading `u1`'s `/protection_plans/p1`, `/protection_templates/tpl1`, `/compatibility_rules/r1`, `/product_formulations/pf1`, `/product_rotation_limits/prl1`, `/product_prices/p1`, `/custom_products/cp1`, `/operational_plans/op1`, or `/procurement_requests/pr1`.
5. **Blanket `list` without owner filter**: `u1` querying `/protection_templates`, `/compatibility_rules`, `/product_formulations`, `/product_rotation_limits`, `/product_prices`, `/custom_products`, `/operational_plans`, or `/procurement_requests` without `where('ownerId', '==', 'u1')`.
6. **Cross-user `update` / `delete`**: `u2` updating or deleting `u1`'s template, rule, formulation mapping, rotation limit, product price, custom product, operational plan, or procurement request.
7. **Owner or base-link hijacking on update**: `u1` updating `ownerId` to `'u2'` on any document, or changing `basePlanId` on an existing `/operational_plans/{id}`.
8. **Shadow/ghost field injection**: `u1` creating or updating a template, rule, rotation limit, product price, custom product, operational plan, or procurement request with `{ isGlobal: true }` or `{ isAdmin: true }`.
9. **Resource poisoning (oversized ID)**: `templateId = 'a'.repeat(500)`, `operationalPlanId = '../etc'`, or `requestId = '../bad'`.
10. **Enum/size/type poisoning**: `templateName = ''` or `templateName.size() > 120`, `operationalName.size() > 140`, `maxApplications = 0`, `price <= 0`, `crops = []`, `sourceUrl = 'javascript:alert(1)'`, `packUnit = 'tons'`, `ruleType = 'arbitrary'`, or `status = 'approved'` on `/procurement_requests`.
11. **Timestamp tampering**: `createdAt` or `updatedAt` set to a client-provided Date instead of `request.time`, or modifying `createdAt` on update.
12. **Malformed ProtectionPlan / ProtectionTemplate / OperationalPlan / ProcurementRequest**: `area <= 0`, `sowingDate = 'not-a-date'`, `plan = []`, `plan.size() > 60`, `basePlanSnapshot = []`, `items = []`, or updating a terminal `'received'`/`'cancelled'` ProcurementRequest.


