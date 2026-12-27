import { listStayDates, type SlotCode } from '../data/destinations';
import type { RoomId } from '../three/types';
import type { HotelBookingRecord, RestaurantReservationRecord } from './resortService';
import type { LockedCurrencyQuote } from './currencyService';

const HOTEL_KEY = 'pashas_resort_local_hotels_v1';
const DINING_KEY = 'pashas_resort_local_dining_v1';

export type StoredHotelBooking = HotelBookingRecord & {
  storageSource: 'device';
  lockedQuote?: LockedCurrencyQuote;
};
export type StoredDiningReservation = RestaurantReservationRecord & { storageSource: 'device' };

function makeCode(prefix: 'STY' | 'RES'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${out}`;
}

function readList<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, rows: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(rows.slice(0, 50)));
  } catch {
    // Ignore quota errors in strict private modes
  }
}

export function listLocalHotelBookings(): StoredHotelBooking[] {
  return readList<StoredHotelBooking>(HOTEL_KEY);
}

export function listLocalRestaurantReservations(): StoredDiningReservation[] {
  return readList<StoredDiningReservation>(DINING_KEY);
}

export function saveLocalHotelBooking(params: {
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
  specialRequests: string;
  lockedQuote?: LockedCurrencyQuote;
}): StoredHotelBooking {
  const dates = listStayDates(params.checkIn, params.checkOut);
  const nights = dates.length;
  if (nights < 1 || nights > 30) {
    throw new Error('Please choose a valid stay between 1 and 30 nights.');
  }
  const guestName = params.guestName.trim().slice(0, 80);
  const guestEmail = params.guestEmail.trim().slice(0, 160);
  if (guestName.length < 2) throw new Error('Please enter your full name.');
  if (guestEmail.length < 5 || !guestEmail.includes('@')) {
    throw new Error('Please provide a valid email address.');
  }

  const record: StoredHotelBooking = {
    id: `local_sty_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: 'local-guest',
    guestName,
    guestEmail,
    locationId: params.locationId,
    locationName: params.locationName,
    roomId: params.roomId,
    roomName: params.roomName,
    availSlotId: `${params.locationId}_${params.roomId}_${params.checkIn}`,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    nights,
    guests: params.guests,
    pricePerNight: params.pricePerNight,
    totalPrice: Number((nights * params.pricePerNight).toFixed(2)),
    specialRequests: params.specialRequests.trim().slice(0, 500),
    confirmationCode: makeCode('STY'),
    status: 'confirmed',
    storageSource: 'device',
    ...(params.lockedQuote ? { lockedQuote: params.lockedQuote } : {}),
  };

  const next = [record, ...listLocalHotelBookings()];
  writeList(HOTEL_KEY, next);
  return record;
}

export function cancelLocalHotelBooking(id: string): void {
  const next = listLocalHotelBookings().map((b) =>
    b.id === id ? { ...b, status: 'cancelled' as const } : b,
  );
  writeList(HOTEL_KEY, next);
}

export function saveLocalRestaurantReservation(params: {
  guestName: string;
  guestEmail: string;
  locationId: string;
  locationName: string;
  restaurantId: string;
  restaurantName: string;
  date: string;
  slotCode: SlotCode;
  slotLabel: string;
  partySize: number;
  notes: string;
}): StoredDiningReservation {
  const guestName = params.guestName.trim().slice(0, 80);
  const guestEmail = params.guestEmail.trim().slice(0, 160);
  if (guestName.length < 2) throw new Error('Please enter your full name.');
  if (guestEmail.length < 5 || !guestEmail.includes('@')) {
    throw new Error('Please provide a valid email address.');
  }

  const record: StoredDiningReservation = {
    id: `local_res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId: 'local-guest',
    guestName,
    guestEmail,
    locationId: params.locationId,
    locationName: params.locationName,
    restaurantId: params.restaurantId,
    restaurantName: params.restaurantName,
    slotId: `${params.locationId}_${params.restaurantId}_${params.date}_${params.slotCode}`,
    date: params.date,
    slotCode: params.slotCode,
    slotLabel: params.slotLabel,
    partySize: params.partySize,
    notes: params.notes.trim().slice(0, 400),
    confirmationCode: makeCode('RES'),
    status: 'confirmed',
    storageSource: 'device',
  };

  const next = [record, ...listLocalRestaurantReservations()];
  writeList(DINING_KEY, next);
  return record;
}

export function cancelLocalRestaurantReservation(id: string): void {
  const next = listLocalRestaurantReservations().map((r) =>
    r.id === id ? { ...r, status: 'cancelled' as const } : r,
  );
  writeList(DINING_KEY, next);
}

export function countLocalRoomBookings(
  locationId: string,
  roomId: RoomId,
  dates: string[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const d of dates) counts[d] = 0;
  for (const b of listLocalHotelBookings()) {
    if (b.status !== 'confirmed' || b.locationId !== locationId || b.roomId !== roomId) continue;
    for (const d of listStayDates(b.checkIn, b.checkOut)) {
      if (d in counts) counts[d] += 1;
    }
  }
  return counts;
}

export function countLocalSlotBookings(
  locationId: string,
  restaurantId: string,
  date: string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of listLocalRestaurantReservations()) {
    if (
      r.status !== 'confirmed' ||
      r.locationId !== locationId ||
      r.restaurantId !== restaurantId ||
      r.date !== date
    ) {
      continue;
    }
    counts[r.slotCode] = (counts[r.slotCode] ?? 0) + 1;
  }
  return counts;
}
