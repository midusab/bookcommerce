# Firestore Security Specification — Alder & Folio

## 1. Data Invariants

1. **PII Isolation**: User profiles (`/users/{userId}`) and orders (`/orders/{orderId}`) contain email addresses and physical shipping addresses. No non-owner user may `get`, `list`, `create`, `update`, or `delete` another user's profile, cart, wishlist, or orders.
2. **Identity Integrity**: Every user-owned document (`UserProfile`, `CartItem`, `WishlistItem`, `Review`, `Order`) MUST enforce `incoming().userId == request.auth.uid` (or `uid == request.auth.uid`) on creation and prevent reassignment of ownership on update.
3. **Email Verification Gate**: All authenticated write operations require `request.auth.token.email_verified == true`.
4. **Strict Key Allowlists**: Every document creation requires exact key compliance (`hasAll` + `hasOnly`), preventing shadow fields such as `isAdmin: true` or `isVerified: true`. Every update requires `affectedKeys().hasOnly(...)` per action.
5. **Bounded Arrays & String Lengths**: All strings have explicit `.size()` ceilings; arrays (`favoriteCategories`, `recentlyViewed`, `order.items`) have strict maximum lengths and element-type checks.
6. **Temporal Integrity**: `createdAt` and `updatedAt` MUST equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` MUST equal `request.time` on update.
7. **Order State Progression & Terminal Locking**: Orders must be created with `status == 'Confirmed'`. Physical shipment updates may only advance step-by-step (`Confirmed` -> `Packed` -> `In Transit` -> `Delivered`), or cancel from `Confirmed` -> `Cancelled`. Once `status` reaches `'Delivered'` or `'Cancelled'`, non-admin updates are strictly rejected.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Review**: Authenticated user `u1` submits a review with `userId: "u2"`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Admin Field on Profile**: Authenticated user `u1` creates `/users/u1` including `"isAdmin": true`. -> Expected: `PERMISSION_DENIED`.
3. **PII Blanket Read on Profile**: Authenticated user `u2` reads `/users/u1`. -> Expected: `PERMISSION_DENIED`.
4. **PII List Scraping on Orders**: Authenticated user `u2` runs `collection(db, 'orders')` list query without `where('userId', '==', 'u2')`. -> Expected: `PERMISSION_DENIED`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a review or order. -> Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: Authenticated user attempts to create `/reviews/` with a 300-character invalid ID containing `$` or `/`. -> Expected: `PERMISSION_DENIED`.
7. **Rating Out-of-Bounds**: Authenticated user submits a review with `rating: 99` or `rating: 0`. -> Expected: `PERMISSION_DENIED`.
8. **Order Initial Status Bypass**: Authenticated user creates an order with `status: "Delivered"` directly. -> Expected: `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Owner attempts to update an order whose existing `status` is `"Delivered"` back to `"Confirmed"`. -> Expected: `PERMISSION_DENIED`.
10. **Order Total Manipulation / Negative Price**: Authenticated user creates an order with `total: -50` or `items: []`. -> Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Authenticated user creates a review with a backdated client timestamp `createdAt` != `request.time`. -> Expected: `PERMISSION_DENIED`.
12. **Cart Cross-User Injection**: Authenticated user `u2` attempts to write to `/users/u1/cart/item1` even if `userId: "u2"`. -> Expected: `PERMISSION_DENIED`.
