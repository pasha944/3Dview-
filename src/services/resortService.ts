import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  DINING_TIME_SLOTS,
  listStayDates,
  type SlotCode,
} from '../data/destinations';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase/firebaseClient';
import type { RoomId } from '../three/types';

export interface ReviewRecord {
  id: string;
  authorUid: string;
  authorName: string;
  locationId: string;
  restaurantId?: string;
  visitType: 'stay' | 'dining' | 'spa' | 'event';
  rating: number;
  title: string;
  comment: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SlotAvailabilityResult {
  slotCode: SlotCode;
  slotLabel: string;
  service: 'Lunch' | 'Dinner';
  totalTables: number;
  bookedTables: number;
  remaining: number;
  status: 'available' | 'limited' | 'full';
}

export interface RoomAvailabilityResult {
  available: boolean;
  minRemaining: number;
  nights: number;
  dates: string[];
  soldOutDates: string[];
}

export interface HotelBookingRecord {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  locationId: string;
  locationName: string;
  roomId: RoomId;
  roomName: string;
  availSlotId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  pricePerNight: number;
  totalPrice: number;
  specialRequests: string;
  confirmationCode: string;
  status: 'confirmed' | 'cancelled';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RestaurantReservationRecord {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  locationId: string;
  locationName: string;
  restaurantId: string;
  restaurantName: string;
  slotId: string;
  date: string;
  slotCode: SlotCode;
  slotLabel: string;
  partySize: number;
  notes: string;
  confirmationCode: string;
  status: 'confirmed' | 'cancelled';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RatingSummary {
  average: number;
  count: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

// ============================================================================
// STABILITY & SPEED: TTL CACHE, IN-FLIGHT DEDUP, TIMEOUT GUARD
// ============================================================================
const REQUEST_TIMEOUT_MS = 8000;
const SLOT_TTL_MS = 30_000;
const REVIEWS_TTL_MS = 60_000;
const BOOKINGS_TTL_MS = 30_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const slotCache = new Map<string, CacheEntry<SlotAvailabilityResult[]>>();
const roomCache = new Map<string, CacheEntry<RoomAvailabilityResult>>();
const hotelBookingsCache = new Map<string, CacheEntry<HotelBookingRecord[]>>();
const diningResCache = new Map<string, CacheEntry<RestaurantReservationRecord[]>>();
let reviewsCache: CacheEntry<ReviewRecord[]> | null = null;

const inflightReviews: { promise: Promise<ReviewRecord[]> | null } = { promise: null };
const inflightHotelBookings = new Map<string, Promise<HotelBookingRecord[]>>();
const inflightDiningRes = new Map<string, Promise<RestaurantReservationRecord[]>>();

function withTimeout<T>(promise: Promise<T>, label: string, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out. Please check your connection and try again.`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function getFresh<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    map.delete(key);
    return null;
  }
  return hit.value;
}

function makeCode(prefix: 'STY' | 'RES'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${out}`;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function restaurantSlotId(
  locationId: string,
  restaurantId: string,
  date: string,
  slotCode: SlotCode,
): string {
  return sanitizeId(`${locationId}_${restaurantId}_${date}_${slotCode}`);
}

export function roomAvailId(
  locationId: string,
  roomId: RoomId,
  date: string,
): string {
  return sanitizeId(`${locationId}_${roomId}_${date}`);
}

export function computeRatingSummary(reviews: ReviewRecord[]): RatingSummary {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (reviews.length === 0) {
    return { average: 0, count: 0, breakdown };
  }
  let total = 0;
  for (const r of reviews) {
    const k = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
    breakdown[k] += 1;
    total += r.rating;
  }
  return {
    average: Number((total / reviews.length).toFixed(1)),
    count: reviews.length,
    breakdown,
  };
}

function sortByCreatedDesc<T extends { createdAt?: Timestamp | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() ?? 0;
    const tb = b.createdAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

function isUserFacingMessage(err: unknown): err is Error {
  return (
    err instanceof Error &&
    (err.message.includes('timed out') ||
      err.message.includes('fully booked') ||
      err.message.includes('No rooms remaining') ||
      err.message.includes('already cancelled') ||
      err.message.includes('Please enter') ||
      err.message.includes('Please provide') ||
      err.message.includes('Please write') ||
      err.message.includes('Please choose'))
  );
}

// ============================================================================
// RESTAURANT AVAILABILITY & RESERVATIONS
// ============================================================================
export async function checkRestaurantAvailability(
  locationId: string,
  restaurantId: string,
  date: string,
  totalTables: number,
  forceRefresh = false,
): Promise<SlotAvailabilityResult[]> {
  const cacheKey = `${locationId}_${restaurantId}_${date}`;
  if (!forceRefresh) {
    const cached = getFresh(slotCache, cacheKey);
    if (cached) return cached;
  }

  try {
    const results = await withTimeout(
      Promise.all(
        DINING_TIME_SLOTS.map(async (slot) => {
          const id = restaurantSlotId(locationId, restaurantId, date, slot.code);
          const snap = await getDoc(doc(db, 'restaurant_slots', id));
          const booked = snap.exists() ? Number(snap.data().bookedTables ?? 0) : 0;
          const capacity = snap.exists() ? Number(snap.data().totalTables ?? totalTables) : totalTables;
          const remaining = Math.max(0, capacity - booked);
          const status: SlotAvailabilityResult['status'] =
            remaining === 0 ? 'full' : remaining === 1 ? 'limited' : 'available';
          return {
            slotCode: slot.code,
            slotLabel: slot.label,
            service: slot.service,
            totalTables: capacity,
            bookedTables: booked,
            remaining,
            status,
          };
        }),
      ),
      'Checking restaurant availability',
    );
    slotCache.set(cacheKey, { value: results, expiresAt: Date.now() + SLOT_TTL_MS });
    return results;
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.GET, `restaurant_slots/${locationId}_${restaurantId}_${date}`);
  }
}

export async function reserveRestaurantTable(params: {
  userId: string;
  guestName: string;
  guestEmail: string;
  locationId: string;
  locationName: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  slotCode: SlotCode;
  slotLabel: string;
  totalTables: number;
  partySize: number;
  notes: string;
}): Promise<RestaurantReservationRecord> {
  const slotId = restaurantSlotId(
    params.locationId,
    params.restaurantId,
    params.date,
    params.slotCode,
  );
  const reservationRef = doc(collection(db, 'restaurant_reservations'));
  const slotRef = doc(db, 'restaurant_slots', slotId);
  const confirmationCode = makeCode('RES');
  const guestName = params.guestName.trim().slice(0, 80);
  const guestEmail = params.guestEmail.trim().slice(0, 160);
  const notes = params.notes.trim().slice(0, 400);

  if (guestName.length < 2) throw new Error('Please enter your full name.');
  if (guestEmail.length < 5) throw new Error('Please provide a valid email address.');

  try {
    await withTimeout(
      runTransaction(db, async (tx) => {
        const slotSnap = await tx.get(slotRef);
        const currentBooked = slotSnap.exists() ? Number(slotSnap.data().bookedTables ?? 0) : 0;
        const capacity = slotSnap.exists()
          ? Number(slotSnap.data().totalTables ?? params.totalTables)
          : params.totalTables;

        if (currentBooked >= capacity) {
          throw new Error('This time slot is now fully booked. Please choose another time.');
        }

        if (slotSnap.exists()) {
          tx.update(slotRef, {
            bookedTables: currentBooked + 1,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(slotRef, {
            locationId: params.locationId,
            restaurantId: params.restaurantId,
            date: params.date,
            slotCode: params.slotCode,
            totalTables: params.totalTables,
            bookedTables: 1,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(reservationRef, {
          userId: params.userId,
          guestName,
          guestEmail,
          locationId: params.locationId,
          locationName: params.locationName.slice(0, 100),
          restaurantId: params.restaurantId,
          restaurantName: params.restaurantName.slice(0, 100),
          slotId,
          date: params.date,
          slotCode: params.slotCode,
          slotLabel: params.slotLabel.slice(0, 20),
          partySize: Math.min(10, Math.max(1, Math.round(params.partySize))),
          notes,
          confirmationCode,
          status: 'confirmed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
      'Reserving table',
      10000,
    );

    slotCache.delete(`${params.locationId}_${params.restaurantId}_${params.date}`);
    diningResCache.delete(params.userId);

    return {
      id: reservationRef.id,
      userId: params.userId,
      guestName,
      guestEmail,
      locationId: params.locationId,
      locationName: params.locationName,
      restaurantId: params.restaurantId,
      restaurantName: params.restaurantName,
      slotId,
      date: params.date,
      slotCode: params.slotCode,
      slotLabel: params.slotLabel,
      partySize: params.partySize,
      notes,
      confirmationCode,
      status: 'confirmed',
    };
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.WRITE, `restaurant_reservations/${reservationRef.id}`);
  }
}

export async function cancelRestaurantReservation(
  reservation: RestaurantReservationRecord,
): Promise<void> {
  const resRef = doc(db, 'restaurant_reservations', reservation.id);
  const slotRef = doc(db, 'restaurant_slots', reservation.slotId);
  try {
    await withTimeout(
      runTransaction(db, async (tx) => {
        const resSnap = await tx.get(resRef);
        if (!resSnap.exists() || resSnap.data().status !== 'confirmed') {
          throw new Error('This reservation is already cancelled.');
        }
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists()) {
          const cur = Number(slotSnap.data().bookedTables ?? 0);
          if (cur > 0) {
            tx.update(slotRef, {
              bookedTables: cur - 1,
              updatedAt: serverTimestamp(),
            });
          }
        }
        tx.update(resRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }),
      'Cancelling reservation',
      10000,
    );
    slotCache.delete(`${reservation.locationId}_${reservation.restaurantId}_${reservation.date}`);
    diningResCache.delete(reservation.userId);
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `restaurant_reservations/${reservation.id}`);
  }
}

// ============================================================================
// HOTEL ROOM AVAILABILITY & BOOKINGS
// ============================================================================
export async function checkRoomAvailability(
  locationId: string,
  roomId: RoomId,
  checkIn: string,
  checkOut: string,
  totalRooms: number,
  forceRefresh = false,
): Promise<RoomAvailabilityResult> {
  const dates = listStayDates(checkIn, checkOut);
  if (dates.length === 0) {
    return { available: false, minRemaining: 0, nights: 0, dates: [], soldOutDates: [] };
  }
  const cacheKey = `${locationId}_${roomId}_${checkIn}_${checkOut}`;
  if (!forceRefresh) {
    const cached = getFresh(roomCache, cacheKey);
    if (cached) return cached;
  }

  try {
    const snaps = await withTimeout(
      Promise.all(
        dates.map((d) => getDoc(doc(db, 'room_availability', roomAvailId(locationId, roomId, d)))),
      ),
      'Checking room availability',
    );
    let minRemaining = totalRooms;
    const soldOutDates: string[] = [];
    snaps.forEach((snap, idx) => {
      const booked = snap.exists() ? Number(snap.data().bookedRooms ?? 0) : 0;
      const cap = snap.exists() ? Number(snap.data().totalRooms ?? totalRooms) : totalRooms;
      const rem = Math.max(0, cap - booked);
      if (rem < minRemaining) minRemaining = rem;
      if (rem === 0) soldOutDates.push(dates[idx]);
    });
    const result: RoomAvailabilityResult = {
      available: soldOutDates.length === 0,
      minRemaining,
      nights: dates.length,
      dates,
      soldOutDates,
    };
    roomCache.set(cacheKey, { value: result, expiresAt: Date.now() + SLOT_TTL_MS });
    return result;
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.GET, `room_availability/${locationId}_${roomId}`);
  }
}

export async function createHotelBooking(params: {
  userId: string;
  guestName: string;
  guestEmail: string;
  locationId: string;
  locationName: string;
  roomId: RoomId;
  roomName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  pricePerNight: number;
  totalRooms: number;
  specialRequests: string;
}): Promise<HotelBookingRecord> {
  const dates = listStayDates(params.checkIn, params.checkOut);
  if (dates.length < 1 || dates.length > 30) {
    throw new Error('Please choose a valid stay between 1 and 30 nights.');
  }
  const guestName = params.guestName.trim().slice(0, 80);
  const guestEmail = params.guestEmail.trim().slice(0, 160);
  const specialRequests = params.specialRequests.trim().slice(0, 500);
  if (guestName.length < 2) throw new Error('Please enter your full name.');
  if (guestEmail.length < 5) throw new Error('Please provide a valid email address.');

  const bookingRef = doc(collection(db, 'hotel_bookings'));
  const availSlotId = roomAvailId(params.locationId, params.roomId, params.checkIn);
  const confirmationCode = makeCode('STY');
  const nights = dates.length;
  const totalPrice = Number((nights * params.pricePerNight).toFixed(2));

  try {
    await withTimeout(
      runTransaction(db, async (tx) => {
        const refs = dates.map((d) =>
          doc(db, 'room_availability', roomAvailId(params.locationId, params.roomId, d)),
        );
        const snaps = await Promise.all(refs.map((r) => tx.get(r)));

        snaps.forEach((snap, idx) => {
          const booked = snap.exists() ? Number(snap.data().bookedRooms ?? 0) : 0;
          const cap = snap.exists() ? Number(snap.data().totalRooms ?? params.totalRooms) : params.totalRooms;
          if (booked >= cap) {
            throw new Error(`No rooms remaining on ${dates[idx]}. Please pick different dates.`);
          }
        });

        snaps.forEach((snap, idx) => {
          const d = dates[idx];
          const booked = snap.exists() ? Number(snap.data().bookedRooms ?? 0) : 0;
          if (snap.exists()) {
            tx.update(refs[idx], {
              bookedRooms: booked + 1,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(refs[idx], {
              locationId: params.locationId,
              roomId: params.roomId,
              date: d,
              totalRooms: params.totalRooms,
              bookedRooms: 1,
              updatedAt: serverTimestamp(),
            });
          }
        });

        tx.set(bookingRef, {
          userId: params.userId,
          guestName,
          guestEmail,
          locationId: params.locationId,
          locationName: params.locationName.slice(0, 100),
          roomId: params.roomId,
          roomName: params.roomName.slice(0, 80),
          availSlotId,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          nights,
          guests: Math.min(8, Math.max(1, Math.round(params.guests))),
          pricePerNight: params.pricePerNight,
          totalPrice,
          specialRequests,
          confirmationCode,
          status: 'confirmed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }),
      'Confirming stay',
      10000,
    );

    roomCache.delete(`${params.locationId}_${params.roomId}_${params.checkIn}_${params.checkOut}`);
    hotelBookingsCache.delete(params.userId);

    return {
      id: bookingRef.id,
      userId: params.userId,
      guestName,
      guestEmail,
      locationId: params.locationId,
      locationName: params.locationName,
      roomId: params.roomId,
      roomName: params.roomName,
      availSlotId,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights,
      guests: params.guests,
      pricePerNight: params.pricePerNight,
      totalPrice,
      specialRequests,
      confirmationCode,
      status: 'confirmed',
    };
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.WRITE, `hotel_bookings/${bookingRef.id}`);
  }
}

export async function cancelHotelBooking(booking: HotelBookingRecord): Promise<void> {
  const bookingRef = doc(db, 'hotel_bookings', booking.id);
  const dates = listStayDates(booking.checkIn, booking.checkOut);
  try {
    await withTimeout(
      runTransaction(db, async (tx) => {
        const snap = await tx.get(bookingRef);
        if (!snap.exists() || snap.data().status !== 'confirmed') {
          throw new Error('This booking is already cancelled.');
        }
        const nightRefs = dates.map((d) =>
          doc(db, 'room_availability', roomAvailId(booking.locationId, booking.roomId, d)),
        );
        const nightSnaps = await Promise.all(nightRefs.map((r) => tx.get(r)));
        nightSnaps.forEach((nSnap, idx) => {
          if (nSnap.exists()) {
            const cur = Number(nSnap.data().bookedRooms ?? 0);
            if (cur > 0) {
              tx.update(nightRefs[idx], {
                bookedRooms: cur - 1,
                updatedAt: serverTimestamp(),
              });
            }
          }
        });
        tx.update(bookingRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }),
      'Cancelling stay',
      10000,
    );
    roomCache.delete(`${booking.locationId}_${booking.roomId}_${booking.checkIn}_${booking.checkOut}`);
    hotelBookingsCache.delete(booking.userId);
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `hotel_bookings/${booking.id}`);
  }
}

export async function listUserHotelBookings(
  userId: string,
  forceRefresh = false,
): Promise<HotelBookingRecord[]> {
  if (!forceRefresh) {
    const cached = getFresh(hotelBookingsCache, userId);
    if (cached) return cached;
  }
  const existing = inflightHotelBookings.get(userId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const q = query(
        collection(db, 'hotel_bookings'),
        where('userId', '==', userId),
        limit(50),
      );
      const snap = await withTimeout(getDocs(q), 'Loading hotel bookings');
      const rows = sortByCreatedDesc(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HotelBookingRecord, 'id'>) })),
      );
      hotelBookingsCache.set(userId, { value: rows, expiresAt: Date.now() + BOOKINGS_TTL_MS });
      return rows;
    } catch (err) {
      if (isUserFacingMessage(err)) throw err;
      handleFirestoreError(err, OperationType.LIST, 'hotel_bookings');
    } finally {
      inflightHotelBookings.delete(userId);
    }
  })();
  inflightHotelBookings.set(userId, task);
  return task;
}

export async function listUserRestaurantReservations(
  userId: string,
  forceRefresh = false,
): Promise<RestaurantReservationRecord[]> {
  if (!forceRefresh) {
    const cached = getFresh(diningResCache, userId);
    if (cached) return cached;
  }
  const existing = inflightDiningRes.get(userId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const q = query(
        collection(db, 'restaurant_reservations'),
        where('userId', '==', userId),
        limit(50),
      );
      const snap = await withTimeout(getDocs(q), 'Loading table reservations');
      const rows = sortByCreatedDesc(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RestaurantReservationRecord, 'id'>),
        })),
      );
      diningResCache.set(userId, { value: rows, expiresAt: Date.now() + BOOKINGS_TTL_MS });
      return rows;
    } catch (err) {
      if (isUserFacingMessage(err)) throw err;
      handleFirestoreError(err, OperationType.LIST, 'restaurant_reservations');
    } finally {
      inflightDiningRes.delete(userId);
    }
  })();
  inflightDiningRes.set(userId, task);
  return task;
}

// ============================================================================
// PUBLIC RATINGS & REVIEWS
// ============================================================================
export async function listAllReviews(forceRefresh = false): Promise<ReviewRecord[]> {
  if (!forceRefresh && reviewsCache && Date.now() <= reviewsCache.expiresAt) {
    return reviewsCache.value;
  }
  if (inflightReviews.promise) return inflightReviews.promise;

  const task = (async () => {
    try {
      const q = query(collection(db, 'reviews'), limit(100));
      const snap = await withTimeout(getDocs(q), 'Loading guest reviews');
      const rows = sortByCreatedDesc(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewRecord, 'id'>) })),
      );
      reviewsCache = { value: rows, expiresAt: Date.now() + REVIEWS_TTL_MS };
      return rows;
    } catch (err) {
      if (isUserFacingMessage(err)) throw err;
      handleFirestoreError(err, OperationType.LIST, 'reviews');
    } finally {
      inflightReviews.promise = null;
    }
  })();
  inflightReviews.promise = task;
  return task;
}

export async function createReview(params: {
  authorUid: string;
  authorName: string;
  locationId: string;
  restaurantId?: string;
  visitType: 'stay' | 'dining' | 'spa' | 'event';
  rating: number;
  title: string;
  comment: string;
}): Promise<ReviewRecord> {
  const ref = doc(collection(db, 'reviews'));
  const authorName = params.authorName.trim().slice(0, 80) || 'Guest';
  const title = params.title.trim().slice(0, 100);
  const comment = params.comment.trim().slice(0, 1000);
  const rating = Math.min(5, Math.max(1, Math.round(params.rating)));

  if (title.length < 2) throw new Error('Please enter a short review title.');
  if (comment.length < 10) throw new Error('Please write at least 10 characters in your review.');

  const payload: Record<string, unknown> = {
    authorUid: params.authorUid,
    authorName,
    locationId: params.locationId,
    visitType: params.visitType,
    rating,
    title,
    comment,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.restaurantId) {
    payload.restaurantId = sanitizeId(params.restaurantId).slice(0, 64);
  }

  try {
    await withTimeout(setDoc(ref, payload), 'Publishing review');
    reviewsCache = null;
    return {
      id: ref.id,
      authorUid: params.authorUid,
      authorName,
      locationId: params.locationId,
      restaurantId: params.restaurantId || undefined,
      visitType: params.visitType,
      rating,
      title,
      comment,
    };
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.CREATE, `reviews/${ref.id}`);
  }
}

export async function updateReview(
  reviewId: string,
  params: {
    rating: number;
    visitType: 'stay' | 'dining' | 'spa' | 'event';
    title: string;
    comment: string;
  },
): Promise<void> {
  const title = params.title.trim().slice(0, 100);
  const comment = params.comment.trim().slice(0, 1000);
  const rating = Math.min(5, Math.max(1, Math.round(params.rating)));
  if (title.length < 2) throw new Error('Please enter a short review title.');
  if (comment.length < 10) throw new Error('Please write at least 10 characters in your review.');

  try {
    await withTimeout(
      updateDoc(doc(db, 'reviews', reviewId), {
        rating,
        visitType: params.visitType,
        title,
        comment,
        updatedAt: serverTimestamp(),
      }),
      'Updating review',
    );
    reviewsCache = null;
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function deleteReview(reviewId: string): Promise<void> {
  try {
    await withTimeout(deleteDoc(doc(db, 'reviews', reviewId)), 'Deleting review');
    reviewsCache = null;
  } catch (err) {
    if (isUserFacingMessage(err)) throw err;
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
  }
}
