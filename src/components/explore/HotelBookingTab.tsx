import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Users,
} from 'lucide-react';
import {
  addDaysIso,
  formatIsoDate,
  type ResortLocation,
} from '../../data/destinations';
import {
  formatMemberSummaryLine,
  useGuestProfile,
} from '../../context/GuestProfileContext';
import { useFirebase } from '../../firebase/FirebaseProvider';
import {
  countLocalRoomBookings,
  saveLocalHotelBooking,
} from '../../services/guestBookingStore';
import {
  checkRoomAvailability,
  createHotelBooking,
  type HotelBookingRecord,
  type RoomAvailabilityResult,
} from '../../services/resortService';
import {
  convertUsdAmount,
  fetchLiveExchangeRates,
  formatCurrencyAmount,
  formatLockedQuoteNote,
  formatUnitRate,
  getBrowserCurrencySignals,
  predictGuestCurrency,
  type CurrencyPrediction,
  type LiveRatesResponse,
  type LockedCurrencyQuote,
} from '../../services/currencyService';
import type { RoomId } from '../../three/types';
import { CheckoutCurrencyPanel } from './CheckoutCurrencyPanel';

interface HotelBookingTabProps {
  location: ResortLocation;
  initialRoomId?: RoomId;
  onBookingCreated: (booking: HotelBookingRecord) => void;
  onViewBookings?: () => void;
}

export function HotelBookingTab({
  location,
  initialRoomId,
  onBookingCreated,
  onViewBookings,
}: HotelBookingTabProps) {
  const { user, signInWithGoogle, authBusy } = useFirebase();
  const { guest, openEntryModal, formatPartyNotes } = useGuestProfile();
  const today = formatIsoDate(new Date());

  const [selectedRoomId, setSelectedRoomId] = useState<RoomId>(
    initialRoomId ?? location.rooms[0].id,
  );
  const [checkIn, setCheckIn] = useState<string>(() => addDaysIso(today, 2));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysIso(today, 4));
  const [guests, setGuests] = useState<number>(() => {
    const initialRoom =
      location.rooms.find((r) => r.id === (initialRoomId ?? location.rooms[0].id)) ??
      location.rooms[0];
    return Math.min(initialRoom.maxGuests, Math.max(1, guest?.memberCount ?? 2));
  });

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<RoomAvailabilityResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [guestName, setGuestName] = useState(() => guest?.fullName ?? '');
  const [guestEmail, setGuestEmail] = useState(() => guest?.email ?? '');
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<HotelBookingRecord | null>(null);
  const [confirmedQuote, setConfirmedQuote] = useState<LockedCurrencyQuote | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // AI currency prediction & live FX state (scoped strictly to hotel checkout)
  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [isManualOverride, setIsManualOverride] = useState(false);
  const manualOverrideRef = useRef(false);
  const [prediction, setPrediction] = useState<CurrencyPrediction | null>(null);
  const [predictionLoading, setPredictionLoading] = useState(false);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [ratesData, setRatesData] = useState<LiveRatesResponse | null>(null);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);

  useEffect(() => {
    if (initialRoomId && location.rooms.some((r) => r.id === initialRoomId)) {
      setSelectedRoomId(initialRoomId);
    } else {
      setSelectedRoomId(location.rooms[0].id);
    }
    setAvailability(null);
    setConfirmed(null);
  }, [location, initialRoomId]);

  useEffect(() => {
    if (guest) {
      setGuestName(guest.fullName);
      setGuestEmail(guest.email);
      setGuests((prev) => Math.max(1, guest.memberCount || prev));
    } else if (user) {
      setGuestName((prev) => prev || user.displayName || '');
      setGuestEmail((prev) => prev || user.email || '');
    }
  }, [guest, user]);

  useEffect(() => {
    const targetRoom =
      location.rooms.find((r) => r.id === selectedRoomId) ?? location.rooms[0];
    setGuests((prev) => Math.min(targetRoom.maxGuests, Math.max(1, prev)));
  }, [location.rooms, selectedRoomId]);

  const room =
    location.rooms.find((r) => r.id === selectedRoomId) ?? location.rooms[0];

  const loadCurrencyData = useCallback(
    async (forceRefreshRates = false) => {
      const signals = getBrowserCurrencySignals(guest?.phone);

      setRatesLoading(true);
      setRatesError(null);
      const ratesPromise = fetchLiveExchangeRates(forceRefreshRates)
        .then((res) => {
          setRatesData(res);
        })
        .catch((err) => {
          setRatesError(
            err instanceof Error ? err.message : 'Live exchange rates are temporarily unavailable.',
          );
        })
        .finally(() => {
          setRatesLoading(false);
        });

      setPredictionLoading(true);
      setPredictionError(null);
      const predictPromise = predictGuestCurrency(signals)
        .then((pred) => {
          setPrediction(pred);
          if (!manualOverrideRef.current) {
            setSelectedCurrency(pred.currencyCode);
          }
        })
        .catch((err) => {
          setPredictionError(
            err instanceof Error
              ? err.message
              : 'Unable to predict currency right now. You can choose a currency manually.',
          );
        })
        .finally(() => {
          setPredictionLoading(false);
        });

      await Promise.all([ratesPromise, predictPromise]);
    },
    [guest?.phone],
  );

  useEffect(() => {
    if (!availability?.available) return;
    void loadCurrencyData(false);
  }, [availability?.available, loadCurrencyData]);

  const activeCurrencyCode = selectedCurrency.toUpperCase();
  const activeLiveRate =
    activeCurrencyCode === 'USD'
      ? 1
      : (ratesData?.rates?.[activeCurrencyCode] ?? null);
  const hasActiveConvertedQuote =
    activeLiveRate !== null && availability !== null && availability.available;
  const currentTotalUsd = availability ? availability.nights * room.pricePerNight : 0;
  const currentConvertedTotal =
    hasActiveConvertedQuote && activeLiveRate !== null
      ? convertUsdAmount(currentTotalUsd, activeLiveRate, activeCurrencyCode)
      : null;

  const handleCheck = useCallback(async (force = false) => {
    if (checkOut <= checkIn) {
      setCheckError('Check-out date must be after check-in date.');
      return;
    }
    setChecking(true);
    setCheckError(null);
    setBookingError(null);
    try {
      const res = await checkRoomAvailability(
        location.id,
        room.id,
        checkIn,
        checkOut,
        room.totalRooms,
        force,
      );
      if (res.nights > 30) {
        setCheckError('Please select a stay of 30 nights or fewer.');
        return;
      }
      const localCounts = countLocalRoomBookings(location.id, room.id, res.dates);
      const localMax = Object.values(localCounts).reduce((a, b) => Math.max(a, b), 0);
      const adjustedRemaining = Math.max(0, res.minRemaining - localMax);
      setAvailability({
        ...res,
        minRemaining: adjustedRemaining,
        available: res.available && adjustedRemaining > 0,
      });
    } catch (err) {
      setCheckError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to check room availability right now. Please try again.',
      );
    } finally {
      setChecking(false);
    }
  }, [location.id, room, checkIn, checkOut]);

  useEffect(() => {
    setConfirmed(null);
    void handleCheck(false);
  }, [handleCheck]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!availability || !availability.available) return;

    setSubmitting(true);
    setBookingError(null);
    const resolvedName = (guestName || guest?.fullName || user?.displayName || '').trim();
    const resolvedEmail = (guestEmail || guest?.email || user?.email || '').trim();

    // Build locked pay-at-resort currency quote snapshot
    const lockedQuote: LockedCurrencyQuote | undefined =
      activeLiveRate !== null && activeCurrencyCode !== 'USD' && ratesData
        ? {
            currencyCode: activeCurrencyCode,
            exchangeRate: activeLiveRate,
            convertedPerNight: convertUsdAmount(
              room.pricePerNight,
              activeLiveRate,
              activeCurrencyCode,
            ),
            convertedTotal: convertUsdAmount(
              availability.nights * room.pricePerNight,
              activeLiveRate,
              activeCurrencyCode,
            ),
            baseTotalUsd: Number((availability.nights * room.pricePerNight).toFixed(2)),
            rateSource: ratesData.provider,
            rateDate: ratesData.updatedAt,
            lockedAt: new Date().toISOString(),
          }
        : {
            currencyCode: 'USD',
            exchangeRate: 1,
            convertedPerNight: room.pricePerNight,
            convertedTotal: Number((availability.nights * room.pricePerNight).toFixed(2)),
            baseTotalUsd: Number((availability.nights * room.pricePerNight).toFixed(2)),
            rateSource: 'Resort base USD',
            rateDate: new Date().toISOString().slice(0, 10),
            lockedAt: new Date().toISOString(),
          };

    const quoteLine = formatLockedQuoteNote(lockedQuote);
    const remainingBudget = Math.max(0, 500 - quoteLine.length - 3);
    const partyAndRequests = formatPartyNotes(remainingBudget, specialRequests);
    const combinedRequests = (
      partyAndRequests ? `${quoteLine} | ${partyAndRequests}` : quoteLine
    ).slice(0, 500);

    try {
      let record: HotelBookingRecord;
      if (user && user.emailVerified) {
        record = await createHotelBooking({
          userId: user.uid,
          guestName: resolvedName || 'Guest',
          guestEmail: resolvedEmail,
          locationId: location.id,
          locationName: location.name,
          roomId: room.id,
          roomName: room.name,
          checkIn,
          checkOut,
          guests: Math.min(room.maxGuests, guests),
          pricePerNight: room.pricePerNight,
          totalRooms: room.totalRooms,
          specialRequests: combinedRequests,
        });
      } else {
        // Instant one-step booking saved locally without forcing Google sign-in
        record = saveLocalHotelBooking({
          guestName: resolvedName,
          guestEmail: resolvedEmail,
          locationId: location.id,
          locationName: location.name,
          roomId: room.id,
          roomName: room.name,
          checkIn,
          checkOut,
          guests: Math.min(room.maxGuests, guests),
          pricePerNight: room.pricePerNight,
          specialRequests: combinedRequests,
          lockedQuote,
        });
      }
      setConfirmed(record);
      setConfirmedQuote(lockedQuote);
      setSpecialRequests('');
      onBookingCreated(record);
      await handleCheck(true);
    } catch (err) {
      setBookingError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Unable to complete booking. Please review your details and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Room category picker */}
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
            Step 1 · Select accommodation
          </p>
          <h3 className="font-display text-2xl font-bold text-[#f3efe5]">
            Suites & villas at {location.name}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {location.rooms.map((r) => {
            const active = r.id === room.id;
            const partySizeSaved = guest?.memberCount ?? 0;
            const tooSmall = partySizeSaved > 0 && partySizeSaved > r.maxGuests;
            const fitsParty = partySizeSaved > 0 && partySizeSaved <= r.maxGuests;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setSelectedRoomId(r.id);
                  if (guests > r.maxGuests) setGuests(r.maxGuests);
                }}
                className={`flex flex-col gap-2 rounded-sm border p-5 text-left transition-colors ${
                  active
                    ? 'border-[#c5a15b] bg-[#164740]'
                    : 'border-[#f3efe5]/14 bg-[#0f302b] hover:border-[#c8bba7]/45'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] tracking-[0.12em] text-[#c5a15b]">
                      {r.label}
                    </p>
                    <h4 className="font-display text-lg font-bold text-[#f3efe5]">
                      {r.name}
                    </h4>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-bold text-[#f3efe5]">
                      ${r.pricePerNight}
                    </p>
                    <p className="text-[11px] text-[#c8bba7]">per night</p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#f3efe5]/80">
                  {r.description}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[#f3efe5]/10 pt-2.5 text-[11px] text-[#c8bba7]">
                  <span>Up to {r.maxGuests} guests</span>
                  {fitsParty && (
                    <span className="font-medium text-emerald-300">
                      · Fits your party of {partySizeSaved}
                    </span>
                  )}
                  {tooSmall && (
                    <span className="font-medium text-amber-300">
                      · Smaller than your party ({partySizeSaved})
                    </span>
                  )}
                  <span>·</span>
                  <span>{r.highlights.join(' · ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dates & Live Availability Check */}
      <div className="space-y-5 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5 sm:p-6">
        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
            Step 2 · Choose dates & check availability
          </p>
          <h4 className="font-display text-xl font-bold text-[#f3efe5]">
            {room.name} · ${room.pricePerNight} / night
          </h4>
          {guest && guest.memberCount > room.maxGuests && (
            <p className="flex items-center gap-1.5 pt-1 text-xs text-amber-300">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Your saved party has {guest.memberCount} members, while {room.name} accommodates up
                to {room.maxGuests} guests. Choose a larger suite or adjust your party size.
              </span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <label className="space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Check-in
            </span>
            <input
              type="date"
              min={today}
              value={checkIn}
              onChange={(e) => {
                const next = e.target.value;
                setCheckIn(next);
                if (checkOut <= next) setCheckOut(addDaysIso(next, 1));
              }}
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] [color-scheme:dark] focus:border-[#c5a15b] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Check-out
            </span>
            <input
              type="date"
              min={addDaysIso(checkIn, 1)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] [color-scheme:dark] focus:border-[#c5a15b] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Guests
            </span>
            <select
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
            >
              {Array.from({ length: room.maxGuests }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'guest' : 'guests'}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void handleCheck(true)}
              disabled={checking}
              className="btn-tactile w-full rounded-sm bg-[#c5a15b] px-5 py-2.5 text-sm font-semibold text-[#141a18] hover:bg-[#f3efe5] disabled:opacity-60"
            >
              {checking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking…</span>
                </>
              ) : (
                <span>Check rooms</span>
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

        {availability && (
          <div className="space-y-5 border-t border-[#f3efe5]/12 pt-5">
            <div
              className={`flex items-start gap-3 rounded-sm border p-4 text-sm ${
                availability.available
                  ? 'border-emerald-400/35 bg-emerald-950/35 text-emerald-100'
                  : 'border-rose-400/35 bg-rose-950/35 text-rose-100'
              }`}
            >
              {availability.available ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  {availability.available
                    ? `Available · ${availability.minRemaining} ${room.name}${availability.minRemaining === 1 ? '' : 's'} left across ${availability.nights} ${availability.nights === 1 ? 'night' : 'nights'}`
                    : `Sold out on: ${availability.soldOutDates.join(', ')}`}
                </p>
                {availability.available && (
                  <p className="text-xs opacity-90">
                    Total stay estimate: $
                    {(availability.nights * room.pricePerNight).toLocaleString()} (
                    {availability.nights} × ${room.pricePerNight} / night)
                  </p>
                )}
              </div>
            </div>

            {confirmed && (
              <div className="space-y-3 rounded-sm border border-[#c5a15b]/60 bg-[#164740] p-4 text-sm text-[#f3efe5]">
                <div className="space-y-1">
                  <p className="font-display text-lg font-bold text-[#c5a15b]">
                    Stay confirmed · {confirmed.confirmationCode}
                  </p>
                  <p className="text-xs text-[#f3efe5]/85">
                    {confirmed.roomName} at {confirmed.locationName} ({confirmed.checkIn} →{' '}
                    {confirmed.checkOut}, {confirmed.nights}{' '}
                    {confirmed.nights === 1 ? 'night' : 'nights'} · $
                    {confirmed.totalPrice.toLocaleString()} USD).
                  </p>
                  {confirmedQuote && confirmedQuote.currencyCode !== 'USD' && (
                    <p className="text-xs font-medium text-[#c5a15b]">
                      Locked pay-at-resort estimate: ≈{' '}
                      {formatCurrencyAmount(
                        confirmedQuote.convertedTotal,
                        confirmedQuote.currencyCode,
                      )}{' '}
                      {confirmedQuote.currencyCode} (1 USD ={' '}
                      {formatUnitRate(confirmedQuote.exchangeRate)} {confirmedQuote.currencyCode},{' '}
                      {confirmedQuote.rateDate})
                    </p>
                  )}
                  {confirmedQuote && confirmedQuote.currencyCode === 'USD' && (
                    <p className="text-xs font-medium text-[#c5a15b]">
                      Pay at resort at check-in · {formatCurrencyAmount(confirmed.totalPrice, 'USD')} USD locked.
                    </p>
                  )}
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

            {availability.available && (
              <form
                onSubmit={handleBook}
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
                    <span>Primary guest name</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs text-[#c8bba7]">
                    <span>Confirmation email</span>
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
                  <span>Arrival notes or requests (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Airport pickup, early check-in, bedding preference…"
                    className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                  />
                </label>

                <CheckoutCurrencyPanel
                  nights={availability.nights}
                  pricePerNightUsd={room.pricePerNight}
                  selectedCurrency={activeCurrencyCode}
                  onSelectCurrency={(code) => {
                    manualOverrideRef.current = true;
                    setIsManualOverride(true);
                    setSelectedCurrency(code);
                  }}
                  prediction={prediction}
                  predictionLoading={predictionLoading}
                  predictionError={predictionError}
                  isManualOverride={isManualOverride}
                  ratesData={ratesData}
                  ratesLoading={ratesLoading}
                  ratesError={ratesError}
                  onRetry={() => void loadCurrencyData(true)}
                  hasPhoneSignal={Boolean(guest?.phone && guest.phone.trim().startsWith('+'))}
                  onEditParty={openEntryModal}
                />

                {bookingError && (
                  <p className="text-xs text-rose-300">{bookingError}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#c8bba7]">
                    {user ? (
                      <span>Cloud-synced to {user.email}</span>
                    ) : (
                      <span>
                        Instant booking enabled — saved on this device.{' '}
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
                        <span>Confirming…</span>
                      </>
                    ) : (
                      <span>
                        Confirm stay ·{' '}
                        {currentConvertedTotal !== null && activeCurrencyCode !== 'USD'
                          ? `≈ ${formatCurrencyAmount(currentConvertedTotal, activeCurrencyCode)}`
                          : `$${currentTotalUsd.toLocaleString()}`}
                      </span>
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
