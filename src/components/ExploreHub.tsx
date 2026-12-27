import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarCheck2,
  Car,
  Clock,
  Compass,
  Dumbbell,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Search,
  Sparkles,
  Star,
  Umbrella,
  Users,
  Utensils,
  Waves,
  Wifi,
  X,
} from 'lucide-react';
import {
  RESORT_LOCATIONS,
  type FacilityItem,
  type LocationRegion,
  type ResortLocation,
} from '../data/destinations';
import { resortConfig } from '../config/resortConfig';
import { useGuestProfile } from '../context/GuestProfileContext';
import { useFirebase } from '../firebase/FirebaseProvider';
import {
  cancelLocalHotelBooking,
  cancelLocalRestaurantReservation,
  listLocalHotelBookings,
  listLocalRestaurantReservations,
} from '../services/guestBookingStore';
import {
  cancelHotelBooking,
  cancelRestaurantReservation,
  computeRatingSummary,
  listAllReviews,
  listUserHotelBookings,
  listUserRestaurantReservations,
  type HotelBookingRecord,
  type RestaurantReservationRecord,
  type ReviewRecord,
} from '../services/resortService';
import { extractLockedQuoteFromRequests } from '../services/currencyService';
import type { RoomId } from '../three/types';
import { HotelBookingTab } from './explore/HotelBookingTab';
import { RestaurantTab } from './explore/RestaurantTab';
import { ReviewsTab } from './explore/ReviewsTab';

const LocationMapSearch = lazy(() =>
  import('./LocationMapSearch').then((m) => ({ default: m.LocationMapSearch })),
);

export type ExploreInitialTab = 'overview' | 'hotel' | 'restaurants' | 'reviews';

export interface ExploreHubProps {
  open: boolean;
  onClose: () => void;
  initialLocationId?: string;
  initialTab?: ExploreInitialTab;
  initialRoomId?: RoomId;
  openMyBookings?: boolean;
  openMapSearch?: boolean;
}

const REGION_FILTERS: Array<'All' | LocationRegion> = [
  'All',
  'Coastal',
  'Rainforest',
  'Mediterranean',
  'Garden',
];

function FacilityIcon({ id }: { id: FacilityItem['id'] }) {
  const cls = 'h-4 w-4 text-[#c5a15b] shrink-0';
  switch (id) {
    case 'pool':
      return <Waves className={cls} aria-hidden="true" />;
    case 'spa':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'dining':
      return <Utensils className={cls} aria-hidden="true" />;
    case 'wifi':
      return <Wifi className={cls} aria-hidden="true" />;
    case 'transfer':
    case 'parking':
      return <Car className={cls} aria-hidden="true" />;
    case 'fitness':
      return <Dumbbell className={cls} aria-hidden="true" />;
    case 'beach':
      return <Umbrella className={cls} aria-hidden="true" />;
    case 'family':
      return <Users className={cls} aria-hidden="true" />;
    default:
      return <Compass className={cls} aria-hidden="true" />;
  }
}

export function ExploreHub({
  open,
  onClose,
  initialLocationId,
  initialTab = 'overview',
  initialRoomId,
  openMyBookings = false,
  openMapSearch = false,
}: ExploreHubProps) {
  const { user, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useFirebase();
  const { guest, openEntryModal } = useGuestProfile();

  const [view, setView] = useState<'directory' | 'detail' | 'bookings' | 'map'>('directory');
  const [mapInitialQuery, setMapInitialQuery] = useState<string>('');
  const [mapAutoSearch, setMapAutoSearch] = useState<boolean>(false);
  const [selectedLocId, setSelectedLocId] = useState<string>(
    initialLocationId ?? RESORT_LOCATIONS[0].id,
  );
  const [activeTab, setActiveTab] = useState<ExploreInitialTab>(initialTab);
  const [regionFilter, setRegionFilter] = useState<'All' | LocationRegion>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'rating' | 'priceLow' | 'priceHigh'>('rating');

  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const [hotelBookings, setHotelBookings] = useState<HotelBookingRecord[]>([]);
  const [diningReservations, setDiningReservations] = useState<RestaurantReservationRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Sync entry intent whenever hub opens
  useEffect(() => {
    if (!open) return;
    if (openMyBookings) {
      setView('bookings');
    } else if (openMapSearch) {
      setMapInitialQuery('');
      setMapAutoSearch(false);
      setView('map');
    } else if (initialLocationId) {
      setSelectedLocId(initialLocationId);
      setActiveTab(initialTab);
      setView('detail');
    } else {
      setView('directory');
    }
    setActionMsg(null);
  }, [open, initialLocationId, initialTab, openMyBookings, openMapSearch]);

  // Escape key closes ExploreHub (unless closing a nested autocomplete dropdown)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-map-dropdown="open"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Load live reviews once per open
  const refreshReviews = useCallback(async (force = false) => {
    setReviewsLoading(true);
    try {
      const rows = await listAllReviews(force);
      setReviews(rows);
    } catch {
      // Keep previous reviews if transient fetch fails
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refreshReviews(false);
  }, [open, refreshReviews]);

  // Load both on-device instant bookings AND signed-in cloud bookings
  const refreshBookings = useCallback(async (force = false) => {
    const localHotels = listLocalHotelBookings();
    const localDining = listLocalRestaurantReservations();

    if (!authReady || !user) {
      setHotelBookings(localHotels);
      setDiningReservations(localDining);
      return;
    }
    setBookingsLoading(true);
    try {
      const [h, d] = await Promise.all([
        listUserHotelBookings(user.uid, force),
        listUserRestaurantReservations(user.uid, force),
      ]);
      setHotelBookings([...localHotels, ...h]);
      setDiningReservations([...localDining, ...d]);
    } catch {
      setHotelBookings(localHotels);
      setDiningReservations(localDining);
    } finally {
      setBookingsLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    if (!open) return;
    void refreshBookings(false);
  }, [open, refreshBookings]);

  const activeBookingsCount = useMemo(
    () =>
      hotelBookings.filter((b) => b.status === 'confirmed').length +
      diningReservations.filter((r) => r.status === 'confirmed').length,
    [hotelBookings, diningReservations],
  );

  const ratingByLoc = useMemo(() => {
    const map: Record<string, { average: number; count: number }> = {};
    for (const loc of RESORT_LOCATIONS) {
      const locRev = reviews.filter((r) => r.locationId === loc.id);
      const s = computeRatingSummary(locRev);
      map[loc.id] = { average: s.average, count: s.count };
    }
    return map;
  }, [reviews]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = RESORT_LOCATIONS.filter((loc) => {
      if (regionFilter !== 'All' && loc.region !== regionFilter) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.city.toLowerCase().includes(q) ||
        loc.country.toLowerCase().includes(q) ||
        loc.restaurants.some((r) => r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q)) ||
        loc.facilities.some((f) => f.label.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'priceLow') return a.rooms[0].pricePerNight - b.rooms[0].pricePerNight;
      if (sortBy === 'priceHigh') return b.rooms[0].pricePerNight - a.rooms[0].pricePerNight;
      return (ratingByLoc[b.id]?.average ?? 0) - (ratingByLoc[a.id]?.average ?? 0);
    });
  }, [regionFilter, searchQuery, sortBy, ratingByLoc]);

  const selectedLocation: ResortLocation =
    RESORT_LOCATIONS.find((l) => l.id === selectedLocId) ?? RESORT_LOCATIONS[0];
  const selectedRating = ratingByLoc[selectedLocation.id] ?? { average: 0, count: 0 };

  if (!open) return null;

  const openLocation = (loc: ResortLocation, tab: ExploreInitialTab = 'overview') => {
    setSelectedLocId(loc.id);
    setActiveTab(tab);
    setView('detail');
    setActionMsg(null);
  };

  const handleCancelHotel = async (booking: HotelBookingRecord) => {
    setCancellingId(booking.id);
    setConfirmCancelId(null);
    setActionMsg(null);
    try {
      if (booking.userId === 'local-guest') {
        cancelLocalHotelBooking(booking.id);
      } else {
        await cancelHotelBooking(booking);
      }
      setActionMsg(`Stay ${booking.confirmationCode} cancelled and dates released.`);
      await refreshBookings(true);
    } catch {
      setActionMsg('Unable to cancel this booking right now.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCancelDining = async (res: RestaurantReservationRecord) => {
    setCancellingId(res.id);
    setConfirmCancelId(null);
    setActionMsg(null);
    try {
      if (res.userId === 'local-guest') {
        cancelLocalRestaurantReservation(res.id);
      } else {
        await cancelRestaurantReservation(res);
      }
      setActionMsg(`Table ${res.confirmationCode} cancelled and seat returned.`);
      await refreshBookings(true);
    } catch {
      setActionMsg('Unable to cancel this reservation right now.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0b231f] text-[#f3efe5]"
      role="dialog"
      aria-modal="true"
      aria-label="Explore resort locations, bookings, restaurants and reviews"
    >
      {/* Top Bar */}
      <header className="safe-top shrink-0 border-b border-[#f3efe5]/12 bg-[#0d2a25] px-5 pb-3.5 sm:px-8">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {view !== 'directory' && (
              <button
                type="button"
                onClick={() => setView('directory')}
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-[#f3efe5]/20 px-3 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">All locations</span>
              </button>
            )}
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#c5a15b]">
                {resortConfig.name}
              </p>
              <h2 className="font-display text-base font-bold tracking-tight text-[#f3efe5] sm:text-lg">
                {view === 'directory'
                  ? 'Explore locations & dining'
                  : view === 'bookings'
                    ? 'My bookings & tables'
                    : view === 'map'
                      ? 'Google Maps location search'
                      : selectedLocation.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {guest && (
              <button
                type="button"
                onClick={openEntryModal}
                title={`Party: ${guest.memberNames.join(', ')}`}
                className="hidden h-9 items-center gap-1.5 rounded-sm border border-[#f3efe5]/20 bg-[#0f302b] px-3 text-xs text-[#f3efe5] hover:border-[#c5a15b] lg:inline-flex"
              >
                <Users className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                <span>
                  {guest.memberCount} {guest.memberCount === 1 ? 'member' : 'members'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (view === 'map') {
                  setView('directory');
                } else {
                  setMapInitialQuery('');
                  setMapAutoSearch(false);
                  setView('map');
                }
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-sm border px-3 text-xs font-medium transition-colors ${
                view === 'map'
                  ? 'border-[#c5a15b] bg-[#c5a15b] text-[#141a18]'
                  : 'border-[#f3efe5]/20 bg-[#123c36] text-[#f3efe5] hover:border-[#c5a15b]'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sm:inline">Map</span>
            </button>

            <button
              type="button"
              onClick={() => setView(view === 'bookings' ? 'directory' : 'bookings')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-sm border px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                view === 'bookings'
                  ? 'border-[#c5a15b] bg-[#c5a15b] text-[#141a18]'
                  : 'border-[#f3efe5]/20 bg-[#123c36] text-[#f3efe5] hover:border-[#c5a15b]'
              }`}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">My bookings</span>
              <span className="sm:hidden">Trips</span>
              {activeBookingsCount > 0 && (
                <span className="rounded-sm bg-[#0b231f]/30 px-1.5 py-0.5 text-[10px] font-semibold">
                  {activeBookingsCount}
                </span>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={signOutUser}
                disabled={authBusy}
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-[#f3efe5]/20 px-3 text-xs text-[#f3efe5] hover:border-[#c5a15b]"
                title={`Signed in as ${user.email}`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">
                  {user.displayName?.split(' ')[0] || 'Sign out'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={authBusy}
                className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-[#f3efe5] px-3 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign in</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close explore hub and return to 3D resort"
              className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[#f3efe5]/20 text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {authError && (
        <div className="flex items-center justify-between gap-4 border-b border-amber-400/25 bg-amber-950/60 px-5 py-2.5 text-xs text-amber-100 sm:px-8">
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="underline underline-offset-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-5 py-7 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-[1320px] space-y-8 pb-10">
          {/* =============================================================== */}
          {/* VIEW 1: LOCATIONS DIRECTORY                                      */}
          {/* =============================================================== */}
          {view === 'directory' && (
            <>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl space-y-2">
                  <p className="text-xs font-medium tracking-[0.2em] text-[#c5a15b]">
                    4 destinations · Direct booking & dining
                  </p>
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#f3efe5] sm:text-4xl">
                    Choose a location, check restaurant tables, or book your stay.
                  </h1>
                  <p className="text-sm text-[#c8bba7]">
                    Browse facilities, guest ratings, and live table or room availability saved
                    directly inside this website.
                  </p>
                </div>

                {/* Search + Sort */}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c8bba7]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search city, restaurant, spa…"
                      className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0f302b] py-2.5 pl-9 pr-3 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/60 focus:border-[#c5a15b] focus:outline-none sm:w-64"
                    />
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'rating' | 'priceLow' | 'priceHigh')
                    }
                    aria-label="Sort locations"
                    className="rounded-sm border border-[#f3efe5]/20 bg-[#0f302b] px-3 py-2.5 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                  >
                    <option value="rating">Sort: Highest rated</option>
                    <option value="priceLow">Sort: Price low to high</option>
                    <option value="priceHigh">Sort: Price high to low</option>
                  </select>
                </div>
              </div>

              {/* Region Filter Tabs */}
              <div className="flex flex-wrap gap-2 border-y border-[#f3efe5]/12 py-3.5">
                {REGION_FILTERS.map((region) => {
                  const active = regionFilter === region;
                  return (
                    <button
                      key={region}
                      type="button"
                      onClick={() => setRegionFilter(region)}
                      className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#f3efe5] text-[#123c36]'
                          : 'border border-[#f3efe5]/18 bg-[#0f302b] text-[#f3efe5]/82 hover:border-[#c5a15b]'
                      }`}
                    >
                      {region}
                    </button>
                  );
                })}
                {reviewsLoading && (
                  <span className="ml-auto self-center text-[11px] text-[#c8bba7]">
                    Refreshing live ratings…
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const q = searchQuery.trim();
                    setMapInitialQuery(q);
                    setMapAutoSearch(q.length > 0);
                    setView('map');
                  }}
                  className={`${reviewsLoading ? '' : 'ml-auto'} inline-flex items-center gap-1.5 rounded-sm border border-[#c5a15b]/55 bg-[#0f302b] px-3.5 py-1.5 text-xs font-medium text-[#c5a15b] hover:bg-[#c5a15b] hover:text-[#141a18]`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Search any location on Google Maps</span>
                </button>
              </div>

              {/* Location Cards Grid */}
              {filteredLocations.length === 0 ? (
                <div className="rounded-sm border border-dashed border-[#f3efe5]/20 p-10 text-center text-sm text-[#c8bba7]">
                  No locations matched your search. Try clearing the filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {filteredLocations.map((loc) => {
                    const stats = ratingByLoc[loc.id] ?? { average: 0, count: 0 };
                    const minPrice = Math.min(...loc.rooms.map((r) => r.pricePerNight));
                    return (
                      <article
                        key={loc.id}
                        className="group flex flex-col overflow-hidden rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] transition-colors hover:border-[#c5a15b]/60"
                      >
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0a211d]">
                          <img
                            src={loc.heroImage}
                            alt={loc.heroAlt}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                          />
                          <div
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b231f]/95 via-[#0b231f]/45 to-transparent"
                            aria-hidden="true"
                          />
                          <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c5a15b]">
                                {loc.region} · {loc.city}
                              </p>
                              <h3 className="font-display text-2xl font-bold text-[#f3efe5]">
                                {loc.name}
                              </h3>
                            </div>
                            <div className="rounded-sm border border-[#f3efe5]/20 bg-[#0b231f]/85 px-2.5 py-1.5 text-right">
                              <div className="flex items-center justify-end gap-1 text-xs font-bold text-[#f3efe5]">
                                <Star className="h-3.5 w-3.5 fill-[#c5a15b] text-[#c5a15b]" aria-hidden="true" />
                                <span>{stats.count > 0 ? stats.average.toFixed(1) : 'New'}</span>
                              </div>
                              <p className="text-[10px] text-[#c8bba7]">
                                {stats.count} {stats.count === 1 ? 'review' : 'reviews'}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-4 p-5">
                          <p className="text-sm leading-relaxed text-[#f3efe5]/84">
                            {loc.tagline}
                          </p>

                          <div className="flex flex-wrap gap-x-4 gap-y-2 border-y border-[#f3efe5]/10 py-3 text-xs text-[#c8bba7]">
                            {loc.facilities.slice(0, 4).map((fac) => (
                              <span key={fac.id} className="inline-flex items-center gap-1.5">
                                <FacilityIcon id={fac.id} />
                                {fac.label}
                              </span>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#c8bba7]">
                            <div>
                              <p>
                                From{' '}
                                <span className="font-display text-lg font-bold text-[#f3efe5]">
                                  ${minPrice}
                                </span>{' '}
                                / night
                              </p>
                              <p className="text-[11px]">
                                Restaurants:{' '}
                                {loc.restaurants.map((r) => r.name).join(' · ')}
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setMapInitialQuery(`${loc.city}, ${loc.country}`);
                                  setMapAutoSearch(true);
                                  setView('map');
                                }}
                                aria-label={`Show ${loc.name} on interactive map`}
                                className="inline-flex items-center gap-1 rounded-sm border border-[#f3efe5]/22 px-3 py-2 text-xs font-medium text-[#c8bba7] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                              >
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Map</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openLocation(loc, 'restaurants')}
                                className="rounded-sm border border-[#c8bba7]/35 px-3.5 py-2 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                              >
                                Check tables
                              </button>
                              <button
                                type="button"
                                onClick={() => openLocation(loc, 'hotel')}
                                className="btn-tactile rounded-sm bg-[#f3efe5] px-4 py-2 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18]"
                              >
                                <span>Explore & book</span>
                                <ArrowRight className="btn-arrow h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <p className="border-t border-[#f3efe5]/10 pt-5 text-xs text-[#c8bba7]/80">
                Sample directory notice: The 4 resort properties, room rates, and table
                capacities shown above are customizable sample listings for demonstration.
                All room bookings, restaurant table availability checks, cancellations, and
                guest ratings/reviews are live and stored securely in the app database.
              </p>
            </>
          )}

          {/* =============================================================== */}
          {/* VIEW 2: SELECTED LOCATION DETAIL                                 */}
          {/* =============================================================== */}
          {view === 'detail' && (
            <>
              {/* Hero Summary Banner */}
              <div className="grid grid-cols-1 gap-6 overflow-hidden rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] lg:grid-cols-12">
                <div className="relative min-h-[220px] lg:col-span-5">
                  <img
                    src={selectedLocation.heroImage}
                    alt={selectedLocation.heroAlt}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-col justify-between gap-5 p-6 lg:col-span-7">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-medium uppercase tracking-[0.18em] text-[#c5a15b]">
                        {selectedLocation.region} · {selectedLocation.city}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#f3efe5]">
                        <Star className="h-3.5 w-3.5 fill-[#c5a15b] text-[#c5a15b]" aria-hidden="true" />
                        {selectedRating.count > 0
                          ? `${selectedRating.average.toFixed(1)} (${selectedRating.count})`
                          : 'No reviews yet'}
                      </span>
                    </div>
                    <h1 className="font-display text-3xl font-extrabold text-[#f3efe5] sm:text-4xl">
                      {selectedLocation.name}
                    </h1>
                    <p className="text-sm leading-relaxed text-[#f3efe5]/85">
                      {selectedLocation.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#f3efe5]/12 pt-4 text-xs text-[#c8bba7]">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                        {selectedLocation.address}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                        Check-in {selectedLocation.checkIn} · Out {selectedLocation.checkOut}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setMapInitialQuery(`${selectedLocation.city}, ${selectedLocation.country}`);
                          setMapAutoSearch(true);
                          setView('map');
                        }}
                        className="inline-flex items-center gap-1.5 text-[#c5a15b] underline decoration-[#c5a15b]/60 underline-offset-4 hover:text-[#f3efe5]"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View on interactive map</span>
                      </button>
                      <a
                        href={selectedLocation.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#f3efe5] underline decoration-[#c5a15b]/60 underline-offset-4 hover:text-[#c5a15b]"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean Section Tabs */}
              <div
                className="flex flex-wrap gap-2 border-b border-[#f3efe5]/14 pb-3"
                role="tablist"
                aria-label="Location sections"
              >
                {(
                  [
                    { id: 'overview', label: 'Overview & Facilities', Icon: Sparkles },
                    { id: 'hotel', label: 'Book Hotel', Icon: BedDouble },
                    { id: 'restaurants', label: 'Restaurants & Availability', Icon: Utensils },
                    {
                      id: 'reviews',
                      label: `Ratings & Reviews (${selectedRating.count})`,
                      Icon: Star,
                    },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-2 rounded-sm px-4 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                        active
                          ? 'bg-[#f3efe5] text-[#123c36]'
                          : 'border border-[#f3efe5]/16 bg-[#0f302b] text-[#f3efe5]/84 hover:border-[#c5a15b]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel */}
              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
                        Facilities & amenities
                      </p>
                      <h3 className="font-display text-2xl font-bold text-[#f3efe5]">
                        Everything included at {selectedLocation.name}
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                      {selectedLocation.facilities.map((fac) => (
                        <div
                          key={fac.id}
                          className="flex items-start gap-3 rounded-sm border border-[#f3efe5]/12 bg-[#0f302b] p-4"
                        >
                          <FacilityIcon id={fac.id} />
                          <div>
                            <p className="text-sm font-semibold text-[#f3efe5]">
                              {fac.label}
                            </p>
                            <p className="mt-0.5 text-xs text-[#c8bba7]">{fac.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('hotel')}
                      className="btn-tactile rounded-sm bg-[#f3efe5] px-6 py-3 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b]"
                    >
                      <span>Book a room or villa</span>
                      <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('restaurants')}
                      className="btn-tactile rounded-sm border border-[#c5a15b] bg-[#164740] px-6 py-3 text-sm font-medium text-[#f3efe5] hover:bg-[#c5a15b] hover:text-[#141a18]"
                    >
                      <Utensils className="h-4 w-4" aria-hidden="true" />
                      <span>Check restaurant availability</span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'hotel' && (
                <HotelBookingTab
                  location={selectedLocation}
                  initialRoomId={initialRoomId}
                  onBookingCreated={() => void refreshBookings(true)}
                  onViewBookings={() => setView('bookings')}
                />
              )}

              {activeTab === 'restaurants' && (
                <RestaurantTab
                  location={selectedLocation}
                  onReservationCreated={() => void refreshBookings(true)}
                  onViewBookings={() => setView('bookings')}
                />
              )}

              {activeTab === 'reviews' && (
                <ReviewsTab
                  location={selectedLocation}
                  reviews={reviews}
                  onRefresh={() => refreshReviews(true)}
                />
              )}
            </>
          )}

          {/* =============================================================== */}
          {/* VIEW 3: MY BOOKINGS & RESTAURANT RESERVATIONS                    */}
          {/* =============================================================== */}
          {view === 'bookings' && (
            <div className="space-y-6">
              {!user && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-[#c5a15b]/30 bg-[#0f302b] p-4 text-sm">
                  <div className="space-y-0.5">
                    <p className="font-medium text-[#f3efe5]">
                      Instant bookings are saved on this device
                    </p>
                    <p className="text-xs text-[#c8bba7]">
                      No sign-in required to book. Optionally sign in with Google to sync bookings across devices.
                    </p>
                    {authError && (
                      <div className="mt-2 flex items-start gap-2 rounded-sm border border-amber-400/35 bg-amber-950/45 p-2.5 text-xs text-amber-100">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                        <span>{authError}</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    disabled={authBusy}
                    className="btn-tactile shrink-0 rounded-sm bg-[#f3efe5] px-4 py-2 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b] disabled:opacity-65"
                  >
                    {authBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Signing in…</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Optional: sign in</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {actionMsg && (
                <div className="rounded-sm border border-[#c5a15b]/50 bg-[#164740] p-4 text-sm text-[#f3efe5]">
                  {actionMsg}
                </div>
              )}

              {bookingsLoading ? (
                <p className="text-sm text-[#c8bba7]">Loading your reservations…</p>
              ) : (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                  {/* Hotel Bookings */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[#f3efe5]/14 pb-3">
                      <BedDouble className="h-5 w-5 text-[#c5a15b]" aria-hidden="true" />
                      <h3 className="font-display text-xl font-bold">
                        Hotel stays ({hotelBookings.length})
                      </h3>
                    </div>

                    {hotelBookings.length === 0 ? (
                      <div className="space-y-3 rounded-sm border border-dashed border-[#f3efe5]/18 p-6 text-sm text-[#c8bba7]">
                        <p>
                          No hotel bookings yet. Choose a location to book a room or villa in one
                          step.
                        </p>
                        <button
                          type="button"
                          onClick={() => setView('directory')}
                          className="rounded-sm bg-[#f3efe5] px-4 py-2 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b]"
                        >
                          Browse locations
                        </button>
                      </div>
                    ) : (
                      hotelBookings.map((b) => (
                        <article
                          key={b.id}
                          className="space-y-2.5 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-medium tracking-[0.14em] text-[#c5a15b]">
                                {b.confirmationCode} ·{' '}
                                {b.userId === 'local-guest' ? 'Saved on device' : 'Cloud synced'}
                              </p>
                              <h4 className="font-display text-lg font-bold text-[#f3efe5]">
                                {b.locationName}
                              </h4>
                              <p className="text-xs text-[#c8bba7]">
                                {b.roomName} · {b.guests} {b.guests === 1 ? 'guest' : 'guests'}
                              </p>
                            </div>
                            <span
                              className={`rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] ${
                                b.status === 'confirmed'
                                  ? 'border border-emerald-400/30 bg-emerald-950/60 text-emerald-300'
                                  : 'border border-rose-400/25 bg-rose-950/50 text-rose-300'
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <p className="text-sm text-[#f3efe5]/85">
                            {b.checkIn} → {b.checkOut} ({b.nights}{' '}
                            {b.nights === 1 ? 'night' : 'nights'}) · $
                            {b.totalPrice.toLocaleString()} USD
                          </p>
                          {(() => {
                            const { quoteLine, remainingRequests } =
                              extractLockedQuoteFromRequests(b.specialRequests);
                            return (
                              <>
                                {quoteLine && (
                                  <p className="rounded-sm border border-[#c5a15b]/30 bg-[#164740]/70 px-3 py-1.5 text-xs font-medium text-[#f3efe5]">
                                    {quoteLine}
                                  </p>
                                )}
                                {remainingRequests && (
                                  <p className="rounded-sm bg-[#0b231f]/70 px-3 py-2 text-xs text-[#c8bba7]">
                                    {remainingRequests}
                                  </p>
                                )}
                              </>
                            );
                          })()}
                          {b.status === 'confirmed' &&
                            (confirmCancelId === b.id ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className="text-xs text-amber-200">Cancel this stay?</span>
                                <button
                                  type="button"
                                  disabled={cancellingId === b.id}
                                  onClick={() => void handleCancelHotel(b)}
                                  className="rounded-sm border border-rose-400/50 bg-rose-950/70 px-3 py-1 text-xs font-medium text-rose-200 hover:bg-rose-900 disabled:opacity-50"
                                >
                                  {cancellingId === b.id ? 'Cancelling…' : 'Confirm cancel'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="rounded-sm border border-[#f3efe5]/20 px-3 py-1 text-xs text-[#c8bba7] hover:text-[#f3efe5]"
                                >
                                  Keep stay
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(b.id)}
                                className="text-xs text-rose-300 underline underline-offset-4 hover:text-rose-200"
                              >
                                Cancel stay & release dates
                              </button>
                            ))}
                        </article>
                      ))
                    )}
                  </div>

                  {/* Restaurant Table Reservations */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[#f3efe5]/14 pb-3">
                      <Utensils className="h-5 w-5 text-[#c5a15b]" aria-hidden="true" />
                      <h3 className="font-display text-xl font-bold">
                        Restaurant tables ({diningReservations.length})
                      </h3>
                    </div>

                    {diningReservations.length === 0 ? (
                      <div className="space-y-3 rounded-sm border border-dashed border-[#f3efe5]/18 p-6 text-sm text-[#c8bba7]">
                        <p>
                          No table reservations yet. Check live dining availability at any location.
                        </p>
                        <button
                          type="button"
                          onClick={() => openLocation(RESORT_LOCATIONS[0], 'restaurants')}
                          className="rounded-sm border border-[#c5a15b]/55 px-4 py-2 text-xs font-semibold text-[#c5a15b] hover:bg-[#c5a15b] hover:text-[#141a18]"
                        >
                          Check dining tables
                        </button>
                      </div>
                    ) : (
                      diningReservations.map((r) => (
                        <article
                          key={r.id}
                          className="space-y-2.5 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-medium tracking-[0.14em] text-[#c5a15b]">
                                {r.confirmationCode} ·{' '}
                                {r.userId === 'local-guest' ? 'Saved on device' : 'Cloud synced'}
                              </p>
                              <h4 className="font-display text-lg font-bold text-[#f3efe5]">
                                {r.restaurantName}
                              </h4>
                              <p className="text-xs text-[#c8bba7]">{r.locationName}</p>
                            </div>
                            <span
                              className={`rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] ${
                                r.status === 'confirmed'
                                  ? 'border border-emerald-400/30 bg-emerald-950/60 text-emerald-300'
                                  : 'border border-rose-400/25 bg-rose-950/50 text-rose-300'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <p className="text-sm text-[#f3efe5]/85">
                            {r.date} at {r.slotLabel} · Party of {r.partySize}
                          </p>
                          {r.notes && (
                            <p className="rounded-sm bg-[#0b231f]/70 px-3 py-2 text-xs text-[#c8bba7]">
                              {r.notes}
                            </p>
                          )}
                          {r.status === 'confirmed' &&
                            (confirmCancelId === r.id ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className="text-xs text-amber-200">Cancel this table?</span>
                                <button
                                  type="button"
                                  disabled={cancellingId === r.id}
                                  onClick={() => void handleCancelDining(r)}
                                  className="rounded-sm border border-rose-400/50 bg-rose-950/70 px-3 py-1 text-xs font-medium text-rose-200 hover:bg-rose-900 disabled:opacity-50"
                                >
                                  {cancellingId === r.id ? 'Cancelling…' : 'Confirm cancel'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="rounded-sm border border-[#f3efe5]/20 px-3 py-1 text-xs text-[#c8bba7] hover:text-[#f3efe5]"
                                >
                                  Keep table
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(r.id)}
                                className="text-xs text-rose-300 underline underline-offset-4 hover:text-rose-200"
                              >
                                Cancel table & release seat
                              </button>
                            ))}
                        </article>
                      ))
                    )}
                  </div>
                    </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 4: INTERACTIVE GOOGLE MAPS LOCATION SELF-SEARCH            */}
          {/* =============================================================== */}
          {view === 'map' && (
            <Suspense
              fallback={
                <div className="flex items-center justify-center gap-2 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-12 text-sm text-[#c8bba7]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#c5a15b]" aria-hidden="true" />
                  <span>Loading Google Maps search…</span>
                </div>
              }
            >
              <LocationMapSearch
                initialQuery={mapInitialQuery}
                autoSearchInitialQuery={mapAutoSearch}
                onSelectResortLocation={(locId) => {
                  setSelectedLocId(locId);
                  setActiveTab('hotel');
                  setView('detail');
                }}
              />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
