# Security Specification — Multi-Location Resort Bookings, Dining Availability & Reviews

## 1. Data Invariants
1. **Default Deny**: No unmatched document path may be read or written.
2. **PII Isolation**:
   - `hotel_bookings`, `restaurant_reservations`, and `users` hold personal guest info (`guestEmail`, `guestName`, `userId`, `specialRequests`). They may ONLY be read, listed, created, or updated by their verified owning user (`request.auth.uid`).
   - `reviews`, `restaurant_slots`, and `room_availability` contain zero email/phone/address PII, so guests can browse properties, ratings, and live availability before signing in.
3. **Identity Integrity**:
   - Every write requires `request.auth != null && request.auth.token.email_verified == true`.
   - `authorUid` / `userId` / `uid` must strictly equal `request.auth.uid` on create and remain immutable on update.
4. **Atomic Capacity Sync**:
   - Creating a `restaurant_reservations` document requires `existsAfter` on the matching `restaurant_slots/{slotId}` where `slotId == locationId + '_' + restaurantId + '_' + date + '_' + slotCode`.
   - Creating a `hotel_bookings` document requires `existsAfter` on the matching `room_availability/{availSlotId}` where `availSlotId == locationId + '_' + roomId + '_' + checkIn`.
   - Slot counters (`bookedTables`, `bookedRooms`) may only move by `+1` or `-1` per update and can never drop below `0` or exceed total capacity (`totalTables`, `totalRooms`).
5. **Terminal State Locking**:
   - Bookings and reservations start at `status: 'confirmed'`. Once transitioned to `'cancelled'`, no further updates or deletions are permitted.
6. **Temporal Integrity**:
   - `createdAt` and `updatedAt` must equal `request.time`.

## 2. "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Identity Spoofing on Review**: Creating a review with `authorUid: "someone-else"` while authenticated as `userA`.
2. **Shadow / Ghost Field on Booking**: Creating a `hotel_bookings` doc with extra field `isPaid: true` or `discount: 100`.
3. **Invalid ID Poisoning**: Creating `reviews/bad$id!!` or a 200-char document ID.
4. **Unverified Email Write**: Creating a reservation with `token.email_verified: false`.
5. **Cross-User PII Read**: Reading or listing `hotel_bookings` owned by `userB` while authenticated as `userA`.
6. **Rating Boundary Poisoning**: Creating a review with `rating: 9` or `rating: 0` or `rating: "5"`.
7. **Orphaned Dining Reservation**: Creating `restaurant_reservations` without atomically creating/updating the matching `restaurant_slots/{slotId}`.
8. **Capacity Overflow**: Updating `restaurant_slots` so `bookedTables > totalTables` or jumping `bookedTables` by `+5` in one write.
9. **Terminal State Re-opening**: Updating a `cancelled` `hotel_bookings` document back to `confirmed`.
10. **Immutable Field Mutation**: Updating `reviews` to change `locationId` or `createdAt` or `authorUid`.
11. **Client Timestamp Forgery**: Creating a review with a backdated `createdAt` instead of `request.time`.
12. **Blanket Booking Deletion**: Attempting `delete` on `hotel_bookings` or `restaurant_reservations` or `restaurant_slots`.
