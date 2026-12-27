import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Users,
  Utensils,
} from 'lucide-react';
import {
  formatIsoDate,
  type ResortLocation,
  type RestaurantInfo,
  type SlotCode,
} from '../../data/destinations';
import {
  formatMemberSummaryLine,
  useGuestProfile,
} from '../../context/GuestProfileContext';
import { useFirebase } from '../../firebase/FirebaseProvider';
import {
  countLocalSlotBookings,
  saveLocalRestaurantReservation,
} from '../../services/guestBookingStore';
import {
  checkRestaurantAvailability,
  reserveRestaurantTable,
  type RestaurantReservationRecord,
  type SlotAvailabilityResult,
} from '../../services/resortService';

interface RestaurantTabProps {
  location: ResortLocation;
  onReservationCreated: (res: RestaurantReservationRecord) => void;
  onViewBookings?: () => void;
}

export function RestaurantTab({
  location,
  onReservationCreated,
  onViewBookings,
}: RestaurantTabProps) {
  const { user, signInWithGoogle, authBusy } = useFirebase();
  const { guest, openEntryModal, formatPartyNotes } = useGuestProfile();
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    location.restaurants[0]?.id ?? '',
  );
  const [date, setDate] = useState<string>(() => formatIsoDate(new Date()));
  const [partySize, setPartySize] = useState<number>(() =>
    Math.min(10, Math.max(1, guest?.memberCount ?? 2)),
  );
  const [selectedSlotCode, setSelectedSlotCode] = useState<SlotCode>('2000');

  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [slots, setSlots] = useState<SlotAvailabilityResult[] | null>(null);

  const [guestName, setGuestName] = useState(() => guest?.fullName ?? '');
  const [guestEmail, setGuestEmail] = useState(() => guest?.email ?? '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<RestaurantReservationRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Sync restaurant choice whenever user changes location
  useEffect(() => {
    setSelectedRestaurantId(location.restaurants[0]?.id ?? '');
    setSlots(null);
    setConfirmed(null);
    setCheckError(null);
    setBookingError(null);
  }, [location]);

  // Autofill name/email/party size from registered guest profile or Google sign-in
  useEffect(() => {
    if (guest) {
      setGuestName(guest.fullName);
      setGuestEmail(guest.email);
      setPartySize(Math.min(10, Math.max(1, guest.memberCount)));
    } else if (user) {
      setGuestName((prev) => prev || user.displayName || '');
      setGuestEmail((prev) => prev || user.email || '');
    }
  }, [guest, user]);

  const restaurant: RestaurantInfo | undefined =
    location.restaurants.find((r) => r.id === selectedRestaurantId) ??
    location.restaurants[0];

  const runAvailabilityCheck = useCallback(async (force = false) => {
    if (!restaurant) return;
    setChecking(true);
    setCheckError(null);
    setBookingError(null);
    try {
      const res = await checkRestaurantAvailability(
        location.id,
        restaurant.id,
        date,
        restaurant.totalTables,
        force,
      );
      const localMap = countLocalSlotBookings(location.id, restaurant.id, date);
      const merged = res.map((slot) => {
        const extra = localMap[slot.slotCode] ?? 0;
        const remaining = Math.max(0, slot.remaining - extra);
        const status: SlotAvailabilityResult['status'] =
          remaining === 0 ? 'full' : remaining === 1 ? 'limited' : 'available';
        return {
          ...slot,
          bookedTables: slot.bookedTables + extra,
          remaining,
          status,
        };
      });
      setSlots(merged);
    } catch (err) {
      setCheckError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to reach live availability right now. Please try again.',
      );
    } finally {
      setChecking(false);
    }
  }, [location.id, restaurant, date]);

  // Automatically load cached/live availability whenever restaurant or date changes
  useEffect(() => {
    setConfirmed(null);
    void runAvailabilityCheck(false);
  }, [runAvailabilityCheck]);

  if (!restaurant) return null;

  const activeSlot = slots?.find((s) => s.slotCode === selectedSlotCode) ?? null;

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlot || activeSlot.status === 'full') return;

    setSubmitting(true);
    setBookingError(null);
    const resolvedName = (guestName || guest?.fullName || user?.displayName || '').trim();
    const resolvedEmail = (guestEmail || guest?.email || user?.email || '').trim();
    const combinedNotes = formatPartyNotes(400, notes);

    try {
      let res: RestaurantReservationRecord;
      if (user && user.emailVerified) {
        res = await reserveRestaurantTable({
          userId: user.uid,
          guestName: resolvedName || 'Guest',
          guestEmail: resolvedEmail,
          locationId: location.id,
          locationName: location.name,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          date,
          slotCode: activeSlot.slotCode,
          slotLabel: activeSlot.slotLabel,
          totalTables: restaurant.totalTables,
          partySize,
          notes: combinedNotes,
        });
      } else {
        // Instant one-step table reservation saved locally without forcing Google sign-in
        res = saveLocalRestaurantReservation({
          guestName: resolvedName,
          guestEmail: resolvedEmail,
          locationId: location.id,
          locationName: location.name,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          date,
          slotCode: activeSlot.slotCode,
          slotLabel: activeSlot.slotLabel,
          partySize,
          notes: combinedNotes,
        });
      }
      setConfirmed(res);
      setNotes('');
      onReservationCreated(res);
      await runAvailabilityCheck(true);
    } catch (err) {
      setBookingError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Could not complete the reservation. Please check your details and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Step 1: Choose particular restaurant */}
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
            Step 1 · Select a restaurant
          </p>
          <h3 className="font-display text-2xl font-bold text-[#f3efe5]">
            Dining venues at {location.name}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {location.restaurants.map((r) => {
            const active = r.id === restaurant.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRestaurantId(r.id)}
                className={`group flex flex-col overflow-hidden rounded-sm border text-left transition-colors ${
                  active
                    ? 'border-[#c5a15b] bg-[#164740]'
                    : 'border-[#f3efe5]/14 bg-[#0f302b] hover:border-[#c8bba7]/45'
                }`}
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#0a211d]">
                  <img
                    src={r.imageUrl}
                    alt={r.imageAlt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-display text-lg font-bold text-[#f3efe5]">
                        {r.name}
                      </h4>
                      <p className="text-xs text-[#c5a15b]">{r.cuisine}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-[#c8bba7]">
                      {r.totalTables} tables / slot
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#f3efe5]/80 sm:text-sm">
                    {r.description}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#f3efe5]/10 pt-2.5 text-[11px] text-[#c8bba7]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#c5a15b]" aria-hidden="true" />
                      {r.hours}
                    </span>
                    <span>·</span>
                    <span>{r.dietaryOptions.join(', ')}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Check Live Table Availability */}
      <div className="space-y-5 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5 sm:p-6">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
            Step 2 · Check live availability
          </p>
          <h4 className="font-display text-xl font-bold text-[#f3efe5]">
            {restaurant.name}
          </h4>
          <p className="text-xs text-[#c8bba7]">{restaurant.ambiance}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Date
            </span>
            <input
              type="date"
              min={formatIsoDate(new Date())}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] [color-scheme:dark] focus:border-[#c5a15b] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Party size
            </span>
            <select
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value))}
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'guest' : 'guests'}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void runAvailabilityCheck(true)}
              disabled={checking || !date}
              className="btn-tactile w-full rounded-sm bg-[#c5a15b] px-5 py-2.5 text-sm font-semibold text-[#141a18] hover:bg-[#f3efe5] disabled:opacity-60"
            >
              {checking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking…</span>
                </>
              ) : (
                <>
                  <Utensils className="h-4 w-4" aria-hidden="true" />
                  <span>Check availability</span>
                </>
              )}
            </button>
          </div>
        </div>

        {checkError && (
          <div className="flex items-start gap-2.5 rounded-sm border border-amber-400/35 bg-amber-950/35 p-3.5 text-xs text-amber-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>{checkError}</span>
          </div>
        )}

        {/* Live slot matrix */}
        {slots && (
          <div className="space-y-4 border-t border-[#f3efe5]/12 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#f3efe5]">
                Live table status for {date} · {partySize}{' '}
                {partySize === 1 ? 'guest' : 'guests'}
              </p>
              <span className="text-[11px] text-[#c8bba7]">
                Select an open time slot to reserve
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {slots.map((slot) => {
                const selected = slot.slotCode === selectedSlotCode;
                const full = slot.status === 'full';
                return (
                  <button
                    key={slot.slotCode}
                    type="button"
                    onClick={() => setSelectedSlotCode(slot.slotCode)}
                    className={`rounded-sm border px-3 py-3 text-left transition-colors ${
                      full
                        ? 'border-[#f3efe5]/12 bg-[#0b231f]/60 text-[#c8bba7]/60'
                        : selected
                          ? 'border-[#c5a15b] bg-[#194c44] text-[#f3efe5]'
                          : 'border-[#f3efe5]/20 bg-[#0b231f] text-[#f3efe5] hover:border-[#c5a15b]/70'
                    }`}
                  >
                    <p className="text-[10px] uppercase tracking-[0.12em] text-[#c8bba7]">
                      {slot.service}
                    </p>
                    <p className="mt-0.5 font-display text-sm font-bold">
                      {slot.slotLabel}
                    </p>
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        full
                          ? 'text-rose-300'
                          : slot.status === 'limited'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {full
                        ? 'Fully booked'
                        : slot.status === 'limited'
                          ? `${slot.remaining} left`
                          : `${slot.remaining} of ${slot.totalTables} open`}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Clear verdict banner for selected slot */}
            {activeSlot && (
              <div
                className={`flex items-start gap-3 rounded-sm border p-4 text-sm ${
                  activeSlot.status === 'full'
                    ? 'border-rose-400/35 bg-rose-950/35 text-rose-100'
                    : activeSlot.status === 'limited'
                      ? 'border-amber-400/35 bg-amber-950/35 text-amber-100'
                      : 'border-emerald-400/35 bg-emerald-950/35 text-emerald-100'
                }`}
              >
                {activeSlot.status === 'full' ? (
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                ) : (
                  <CheckCircle2
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      activeSlot.status === 'limited' ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1">
                  <p className="font-semibold">
                    {activeSlot.status === 'full'
                      ? `${restaurant.name} is fully booked at ${activeSlot.slotLabel}.`
                      : activeSlot.status === 'limited'
                        ? `Available — only ${activeSlot.remaining} table left at ${activeSlot.slotLabel}.`
                        : `Available — ${activeSlot.remaining} of ${activeSlot.totalTables} tables open at ${activeSlot.slotLabel}.`}
                  </p>
                  <p className="text-xs opacity-85">
                    {activeSlot.status === 'full'
                      ? 'Select another highlighted open time slot above or try a different date.'
                      : 'Complete your guest details below to reserve this table instantly.'}
                  </p>
                </div>
              </div>
            )}

            {/* Confirmation receipt */}
            {confirmed && (
              <div className="space-y-3 rounded-sm border border-[#c5a15b]/60 bg-[#164740] p-4 text-sm text-[#f3efe5]">
                <div className="space-y-1">
                  <p className="font-display text-lg font-bold text-[#c5a15b]">
                    Table reserved · {confirmed.confirmationCode}
                  </p>
                  <p className="text-xs text-[#f3efe5]/85">
                    {confirmed.restaurantName} ({confirmed.locationName}) on{' '}
                    {confirmed.date} at {confirmed.slotLabel} for {confirmed.partySize}{' '}
                    {confirmed.partySize === 1 ? 'guest' : 'guests'}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(confirmed.confirmationCode);
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#f3efe5]/28 bg-[#0b231f]/70 px-3 py-1.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        <span>Copied code</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                        <span>Copy code</span>
                      </>
                    )}
                  </button>
                  {onViewBookings && (
                    <button
                      type="button"
                      onClick={onViewBookings}
                      className="rounded-sm bg-[#f3efe5] px-3.5 py-1.5 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b]"
                    >
                      View in My bookings
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Reservation form when selected slot is open */}
            {activeSlot && activeSlot.status !== 'full' && (
              <form
                onSubmit={handleReserve}
                className="space-y-4 border-t border-[#f3efe5]/12 pt-5"
              >
                {guest && (
                  <div className="flex flex-wrap items-start justify-between gap-2 rounded-sm border border-[#c5a15b]/30 bg-[#0b231f]/75 px-3.5 py-2.5 text-xs">
                    <div className="space-y-1">
                      <p className="font-medium text-[#f3efe5]">
                        Party ({guest.memberCount}):{' '}
                        <span className="font-normal text-[#c8bba7]">
                          {guest.members.map(formatMemberSummaryLine).join(', ')}
                        </span>
                      </p>
                      {(guest.phone || guest.idReference || guest.arrivalNotes) && (
                        <p className="text-[11px] text-[#c8bba7]/80">
                          {[
                            guest.phone ? `Phone: ${guest.phone}` : '',
                            guest.idReference ? `ID: ${guest.idReference}` : '',
                            guest.arrivalNotes ? `Arrival: ${guest.arrivalNotes}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={openEntryModal}
                      className="text-[11px] font-medium text-[#c5a15b] underline underline-offset-4 hover:text-[#f3efe5]"
                    >
                      Edit party
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-xs text-[#c8bba7]">
                    <span>Guest full name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs text-[#c8bba7]">
                    <span>Email address</span>
                    <input
                      type="email"
                      required
                      maxLength={160}
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs text-[#c8bba7]">
                  <span>Dietary preferences or seating notes (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Window terrace, celebration, allergies…"
                    className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                  />
                </label>

                {bookingError && (
                  <p className="text-xs text-rose-300">{bookingError}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#c8bba7]">
                    {user ? (
                      <span>Cloud-synced to {user.email}</span>
                    ) : (
                      <span>
                        Instant table hold — saved on this device.{' '}
                        <button
                          type="button"
                          onClick={signInWithGoogle}
                          className="text-[#c5a15b] underline underline-offset-4 hover:text-[#f3efe5]"
                        >
                          Optional: sign in to sync
                        </button>
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || authBusy}
                    className="btn-tactile rounded-sm bg-[#f3efe5] px-6 py-3 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Reserving…</span>
                      </>
                    ) : (
                      <span>Reserve {activeSlot.slotLabel}</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
