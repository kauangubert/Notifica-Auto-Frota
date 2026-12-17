# Security Specification — NotificaFrota

## 1. Data Invariants
1. All documents (`motoristas`, `veiculos`, `notificacoes`, `configuracoes`) live strictly under `/users/{userId}/...` where `userId == request.auth.uid`.
2. Authenticated users MUST have `request.auth.token.email_verified == true`.
3. Every document MUST have `ownerId == request.auth.uid` on creation and `ownerId` MUST remain immutable on update (`incoming().ownerId == existing().ownerId`).
4. `createdAt` MUST equal `request.time` on creation and remain immutable on update; `updatedAt` MUST equal `request.time` on both creation and update.
5. Every document ID path variable MUST pass `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$` and `<= 128` chars) on single-document operations (`get`, `create`, `update`, `delete`).
6. No shadow fields or arbitrary strings > schema bounds are allowed (`keys().hasAll(...)` + `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` + full `isValid[Entity](incoming())` on update).
7. Notifications with `status == 'arquivada'` are locked against field tampering unless restored/managed by owner explicitly via allowed status action, or wait — archived notifications cannot have financial/auto fields altered.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `get` / `list` / `create` on `/users/u1/motoristas/m1`.
2. Verified user `u2` attempting `get` or `list` on `/users/u1/motoristas` (PII isolation).
3. Unverified email user (`email_verified: false`) attempting `create` on `/users/u1/veiculos/v1`.
4. Shadow field injection: `create` on `motoristas` including extra field `isAdmin: true`.
5. Owner spoofing: `create` on `veiculos` with `ownerId: "u2"` inside `/users/u1/veiculos/v1`.
6. Path ID poisoning: `create` on `/users/u1/motoristas/bad$id_1500chars...` exceeding 128 chars or invalid chars.
7. Oversized string DoS: `create` on `motoristas` with `nome` > 160 chars.
8. Client timestamp spoofing: `create` on `notificacoes` with `createdAt` != `request.time`.
9. Immutable field mutation: `update` on `veiculos` changing `ownerId` or `createdAt`.
10. Type poisoning on `update`: setting `ativo: "true"` (string instead of bool) on `motoristas`.
11. Financial tampering on `notificacoes`: setting `valorDesconto: -100` or `percentualDesconto: 150`.
12. Modifying auto/financial fields on an archived notification (`existing().status == 'arquivada'`).
