import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Star,
  X,
} from 'lucide-react';
import { RESORT_LOCATIONS } from '../data/destinations';
import {
  notifyIfGmpQuotaError,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';

interface PlaceSummary {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  googleMapsURI?: string;
  websiteURI?: string;
  viewport?: google.maps.LatLngBounds | null;
}

export interface LocationMapSearchProps {
  /** Optional initial query passed from a resort card or directory filter. */
  initialQuery?: string;
  /** When true (e.g. clicking "View on interactive map"), runs a single Places search once ready. */
  autoSearchInitialQuery?: boolean;
  /** Optional callback to open a matching Pasha's Resort property inside ExploreHub. */
  onSelectResortLocation?: (locationId: string) => void;
}

const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 20, lng: 20 };
const DEFAULT_ZOOM = 2;

function distanceKm(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  if (km < 100) return `${km.toFixed(1)} km away`;
  return `${Math.round(km).toLocaleString()} km away`;
}

function statusBadgeText(status?: string): string | null {
  if (status === 'CLOSED_PERMANENTLY') return 'Permanently closed';
  if (status === 'CLOSED_TEMPORARILY') return 'Temporarily closed';
  return null;
}

function toPlaceSummary(place: google.maps.places.Place): PlaceSummary | null {
  const loc = place.location;
  if (!loc) return null;
  const lat: number = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng: number = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    id: place.id || `${lat.toFixed(5)},${lng.toFixed(5)}`,
    name: place.displayName || 'Selected location',
    address: place.formattedAddress || '',
    location: { lat, lng },
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingCount:
      typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    businessStatus: place.businessStatus ?? undefined,
    googleMapsURI: place.googleMapsURI ?? undefined,
    websiteURI: place.websiteURI ?? undefined,
    viewport: place.viewport ?? null,
  };
}

interface PlaceMarkerProps {
  place: PlaceSummary;
  selected: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
}

function PlaceMarker({ place, selected, onSelect, onCloseInfo }: PlaceMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.name}
        zIndex={selected ? 10 : 1}
        onClick={onSelect}
      >
        <Pin
          background={selected ? '#c5a15b' : '#123c36'}
          borderColor={selected ? '#0b231f' : '#f3efe5'}
          glyphColor={selected ? '#0b231f' : '#c5a15b'}
          scale={selected ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="space-y-1.5 p-0.5 text-[#141a18]">
            <p className="text-sm font-bold leading-snug">{place.name}</p>
            {place.address && (
              <p className="text-xs leading-snug text-[#3d4642]">{place.address}</p>
            )}
            {typeof place.rating === 'number' && (
              <p className="text-xs font-medium text-[#123c36]">
                ★ {place.rating.toFixed(1)}
                {typeof place.userRatingCount === 'number'
                  ? ` (${place.userRatingCount.toLocaleString()} reviews)`
                  : ''}
              </p>
            )}
            {place.googleMapsURI && (
              <a
                href={place.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block pt-0.5 text-xs font-semibold text-[#123c36] underline underline-offset-2"
              >
                Open directions
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapSearchInner({
  initialQuery = '',
  autoSearchInitialQuery = false,
  onSelectResortLocation,
}: LocationMapSearchProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [inputValue, setInputValue] = useState(initialQuery);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [results, setResults] = useState<PlaceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [userPosition, setUserPosition] = useState<google.maps.LatLngLiteral | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [emptyNotice, setEmptyNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastInitialQueryRef = useRef<string>('');
  const autoSearchedKeyRef = useRef<string>('');

  const {
    suggestions,
    isLoading: suggestionsLoading,
    error: suggestionsError,
    retry: retrySuggestions,
    resetSession,
  } = useAutocompleteSuggestions(inputValue, dropdownOpen);

  // Sync input if parent passes a new destination query
  useEffect(() => {
    if (initialQuery && initialQuery !== lastInitialQueryRef.current) {
      lastInitialQueryRef.current = initialQuery;
      setInputValue(initialQuery);
    }
  }, [initialQuery]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  const focusPlace = useCallback(
    (place: PlaceSummary) => {
      setSelectedId(place.id);
      setInfoOpen(true);
      if (!map) return;
      if (place.viewport) {
        map.fitBounds(place.viewport, 48);
      } else {
        map.panTo(place.location);
        map.setZoom(14);
      }
    },
    [map],
  );

  // Execute Places API (New) Text Search (no legacy PlacesService / Geocoder)
  const runTextSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) {
        setStatusError('Enter a city, landmark, hotel, or address to search.');
        return;
      }
      if (!placesLib) {
        setStatusError('Google Maps Places library is still loading. Please try again.');
        return;
      }

      setDropdownOpen(false);
      setSearching(true);
      setStatusError(null);
      setEmptyNotice(null);

      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: q,
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'viewport',
            'rating',
            'userRatingCount',
            'businessStatus',
            'googleMapsURI',
            'websiteURI',
          ],
          maxResultCount: 5,
          language: 'en',
          region: 'US',
        });

        const parsed = (places ?? [])
          .map((p) => toPlaceSummary(p))
          .filter((p): p is PlaceSummary => p !== null);

        if (parsed.length === 0) {
          setResults([]);
          setSelectedId(null);
          setInfoOpen(false);
          setEmptyNotice(`No places found for "${q}". Try a broader city or landmark name.`);
          return;
        }

        setResults(parsed);
        focusPlace(parsed[0]);
        resetSession();
      } catch (err: unknown) {
        const isQuota = notifyIfGmpQuotaError(err);
        setResults([]);
        setSelectedId(null);
        setInfoOpen(false);
        setStatusError(
          isQuota
            ? 'Google Maps quota reached for today. Please try again later.'
            : 'Unable to search this location right now. Please check your connection and try again.',
        );
      } finally {
        setSearching(false);
      }
    },
    [placesLib, focusPlace, resetSession],
  );

  // Latched single-shot search when explicitly navigating from a destination card
  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (!autoSearchInitialQuery || !placesLib || !trimmed) return;
    if (autoSearchedKeyRef.current === trimmed) return;
    autoSearchedKeyRef.current = trimmed;
    void runTextSearch(trimmed);
  }, [autoSearchInitialQuery, placesLib, initialQuery, runTextSearch]);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTextSearch(inputValue);
  };

  const handleSuggestionSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;

      const label = pred.text?.text ?? '';
      setInputValue(label);
      setDropdownOpen(false);
      setSearching(true);
      setStatusError(null);
      setEmptyNotice(null);

      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'viewport',
            'rating',
            'userRatingCount',
            'businessStatus',
            'googleMapsURI',
            'websiteURI',
          ],
        });

        const summary = toPlaceSummary(place);
        resetSession();

        if (!summary) {
          setResults([]);
          setSelectedId(null);
          setInfoOpen(false);
          setEmptyNotice('No map coordinates were returned for that place.');
          return;
        }

        setResults([summary]);
        focusPlace(summary);
      } catch (err: unknown) {
        const isQuota = notifyIfGmpQuotaError(err);
        resetSession();
        setStatusError(
          isQuota
            ? 'Google Maps quota reached for today. Please try again later.'
            : 'Unable to load details for this place. Please try another search.',
        );
      } finally {
        setSearching(false);
      }
    },
    [focusPlace, resetSession],
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusError('Location services are not supported in this browser.');
      return;
    }
    setLocating(true);
    setStatusError(null);
    setEmptyNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserPosition(nextPos);
        if (map) {
          map.panTo(nextPos);
          map.setZoom(13);
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        setStatusError(
          'Could not read your current location. Allow location permission or search a city manually.',
        );
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const selectedPlace = results.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-5">
      {/* Search Header & Controls */}
      <div className="space-y-4 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#c5a15b]">
              Interactive Google Maps
            </p>
            <h2 className="font-display text-2xl font-bold text-[#f3efe5]">
              Search any location you want
            </h2>
            <p className="text-xs text-[#c8bba7]">
              Type any city, beach, hotel, restaurant, or landmark to view live details and
              directions on Google Maps.
            </p>
          </div>

          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-sm border border-[#f3efe5]/24 bg-[#0b231f] px-3.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b] disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
            )}
            <span>Use my location</span>
          </button>
        </div>

        {/* Autocomplete Search Bar */}
        <div ref={containerRef} className="relative">
          <form onSubmit={handleFormSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c8bba7]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={inputValue}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setDropdownOpen(true);
                  setActiveSuggestionIdx(-1);
                  setStatusError(null);
                  setEmptyNotice(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && dropdownOpen) {
                    e.stopPropagation();
                    setDropdownOpen(false);
                    setActiveSuggestionIdx(-1);
                    return;
                  }
                  if (!dropdownOpen || suggestions.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSuggestionIdx((prev) =>
                      prev < suggestions.length - 1 ? prev + 1 : 0,
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSuggestionIdx((prev) =>
                      prev > 0 ? prev - 1 : suggestions.length - 1,
                    );
                  } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                    e.preventDefault();
                    const chosen = suggestions[activeSuggestionIdx];
                    if (chosen) void handleSuggestionSelect(chosen);
                  }
                }}
                placeholder="Search e.g. Goa beach, Paris Eiffel Tower, Kovalam Kerala…"
                aria-label="Search any location on Google Maps"
                autoComplete="off"
                className="w-full rounded-sm border border-[#f3efe5]/24 bg-[#0b231f] py-2.5 pl-9 pr-9 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/55 focus:border-[#c5a15b] focus:outline-none"
              />
              {inputValue && (
                <button
                  type="button"
                  onClick={() => {
                    setInputValue('');
                    setDropdownOpen(false);
                    setEmptyNotice(null);
                    setStatusError(null);
                    resetSession();
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-[#c8bba7] hover:text-[#f3efe5]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={searching || !placesLib}
              className="btn-tactile shrink-0 rounded-sm bg-[#f3efe5] px-5 py-2.5 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] disabled:opacity-60"
            >
              {searching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Searching…</span>
                </>
              ) : (
                <>
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Find on map</span>
                </>
              )}
            </button>
          </form>

          {/* Live Suggestions Dropdown */}
          {dropdownOpen && inputValue.trim().length >= 2 && (
            <div
              data-map-dropdown="open"
              className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-sm border border-[#c5a15b]/40 bg-[#0b231f] shadow-2xl"
            >
              {suggestionsLoading && (
                <div className="flex items-center gap-2 px-4 py-3 text-xs text-[#c8bba7]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c5a15b]" aria-hidden="true" />
                  <span>Fetching suggestions…</span>
                </div>
              )}

              {!suggestionsLoading && suggestionsError && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-amber-200">
                  <span>Suggestions unavailable right now. You can still press Find on map.</span>
                  <button
                    type="button"
                    onClick={retrySuggestions}
                    className="shrink-0 underline underline-offset-4 hover:text-amber-100"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!suggestionsLoading && !suggestionsError && suggestions.length === 0 && (
                <div className="px-4 py-3 text-xs text-[#c8bba7]">
                  No quick suggestions. Press <strong className="text-[#f3efe5]">Find on map</strong>{' '}
                  to search directly.
                </div>
              )}

              {!suggestionsLoading && suggestions.length > 0 && (
                <ul role="listbox" aria-label="Location suggestions" className="divide-y divide-[#f3efe5]/10">
                  {suggestions.map((suggestion, idx) => {
                    const pred = suggestion.placePrediction;
                    if (!pred) return null;
                    const primary = pred.mainText?.text ?? pred.text?.text ?? '';
                    const secondary = pred.secondaryText?.text ?? '';
                    const highlighted = idx === activeSuggestionIdx;
                    return (
                      <li key={pred.placeId || pred.text?.text}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveSuggestionIdx(idx)}
                          onClick={() => void handleSuggestionSelect(suggestion)}
                          className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors ${
                            highlighted ? 'bg-[#164740]' : 'hover:bg-[#123c36]'
                          }`}
                        >
                          <MapPin
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c5a15b]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#f3efe5]">{primary}</p>
                            {secondary && (
                              <p className="truncate text-xs text-[#c8bba7]">{secondary}</p>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Quick-pick Resort Destinations */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#f3efe5]/10 pt-3.5">
          <span className="text-[11px] uppercase tracking-[0.14em] text-[#c8bba7]">
            Resort locations:
          </span>
          {RESORT_LOCATIONS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                const q = `${loc.city}, ${loc.country}`;
                setInputValue(q);
                void runTextSearch(q);
              }}
              className="rounded-sm border border-[#f3efe5]/18 bg-[#0b231f] px-3 py-1.5 text-xs text-[#f3efe5]/90 transition-colors hover:border-[#c5a15b] hover:text-[#c5a15b]"
            >
              {loc.city}
            </button>
          ))}
        </div>

        {statusError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-sm border border-amber-400/35 bg-amber-950/45 px-3.5 py-2.5 text-xs text-amber-100"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>{statusError}</span>
          </div>
        )}

        {emptyNotice && (
          <div className="rounded-sm border border-[#f3efe5]/15 bg-[#0b231f]/80 px-3.5 py-2.5 text-xs text-[#c8bba7]">
            {emptyNotice}
          </div>
        )}
      </div>

      {/* Map Viewport + Live Place Details Side Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="overflow-hidden rounded-sm border border-[#f3efe5]/16 bg-[#0a211d] lg:col-span-8">
          <div className="h-[400px] w-full sm:h-[460px]">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={DEFAULT_CENTER}
              defaultZoom={DEFAULT_ZOOM}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={true}
              fullscreenControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {userPosition && (
                <AdvancedMarker position={userPosition} title="Your current location">
                  <div className="h-4 w-4 rounded-full border-2 border-[#f3efe5] bg-sky-500 shadow-lg" />
                </AdvancedMarker>
              )}

              {results.map((place) => (
                <PlaceMarker
                  key={place.id}
                  place={place}
                  selected={infoOpen && selectedId === place.id}
                  onSelect={() => focusPlace(place)}
                  onCloseInfo={() => setInfoOpen(false)}
                />
              ))}
            </GoogleMap>
          </div>
        </div>

        {/* Results / Live Place Card Sidebar */}
        <div className="flex flex-col gap-3 lg:col-span-4">
          {selectedPlace ? (
            <div className="space-y-3 rounded-sm border border-[#c5a15b]/45 bg-[#0f302b] p-5">
              <div className="space-y-1">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#c5a15b]">
                  Selected location
                </p>
                <h3 className="font-display text-xl font-bold text-[#f3efe5]">
                  {selectedPlace.name}
                </h3>
                {selectedPlace.address && (
                  <p className="text-xs leading-relaxed text-[#c8bba7]">
                    {selectedPlace.address}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 border-y border-[#f3efe5]/12 py-2.5 text-xs">
                {typeof selectedPlace.rating === 'number' && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#f3efe5]">
                    <Star className="h-3.5 w-3.5 fill-[#c5a15b] text-[#c5a15b]" aria-hidden="true" />
                    {selectedPlace.rating.toFixed(1)}
                    {typeof selectedPlace.userRatingCount === 'number' && (
                      <span className="font-normal text-[#c8bba7]">
                        ({selectedPlace.userRatingCount.toLocaleString()})
                      </span>
                    )}
                  </span>
                )}
                {userPosition && (
                  <span className="font-medium text-emerald-300">
                    {formatDistance(distanceKm(userPosition, selectedPlace.location))}
                  </span>
                )}
                {statusBadgeText(selectedPlace.businessStatus) && (
                  <span className="rounded-sm border border-rose-400/35 bg-rose-950/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-rose-200">
                    {statusBadgeText(selectedPlace.businessStatus)}
                  </span>
                )}
                <span className="font-mono text-[11px] text-[#c8bba7]">
                  {selectedPlace.location.lat.toFixed(4)}, {selectedPlace.location.lng.toFixed(4)}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {(selectedPlace.googleMapsURI || userPosition) && (
                  <a
                    href={
                      userPosition
                        ? `https://www.google.com/maps/dir/?api=1&origin=${userPosition.lat},${userPosition.lng}&destination=${selectedPlace.location.lat},${selectedPlace.location.lng}`
                        : selectedPlace.googleMapsURI
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#f3efe5] px-3.5 py-2 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b]"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{userPosition ? 'Route from me' : 'Directions'}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                {selectedPlace.websiteURI && (
                  <a
                    href={selectedPlace.websiteURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-sm border border-[#f3efe5]/25 px-3.5 py-2 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Website</span>
                  </a>
                )}
              </div>

              {onSelectResortLocation && (
                (() => {
                  const matched = RESORT_LOCATIONS.find((loc) =>
                    selectedPlace.name.toLowerCase().includes(loc.city.split(',')[0].toLowerCase()) ||
                    selectedPlace.address.toLowerCase().includes(loc.city.split(',')[0].toLowerCase()),
                  );
                  if (!matched) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => onSelectResortLocation(matched.id)}
                      className="w-full rounded-sm border border-[#c5a15b]/60 bg-[#164740] px-3.5 py-2 text-xs font-semibold text-[#f3efe5] hover:bg-[#c5a15b] hover:text-[#141a18]"
                    >
                      Book {matched.name}
                    </button>
                  );
                })()
              )}
            </div>
          ) : (
            <div className="rounded-sm border border-dashed border-[#f3efe5]/20 bg-[#0f302b]/60 p-5 text-xs leading-relaxed text-[#c8bba7]">
              Search any destination above or choose a quick resort location to display its live
              Google Maps pin, ratings, address, and directions here.
            </div>
          )}

          {results.length > 1 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c8bba7]">
                Matching results ({results.length})
              </p>
              <div className="max-h-[250px] space-y-2 overflow-y-auto pr-1">
                {results.map((place) => {
                  const active = place.id === selectedId;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => focusPlace(place)}
                      className={`w-full rounded-sm border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#c5a15b] bg-[#164740]'
                          : 'border-[#f3efe5]/14 bg-[#0f302b] hover:border-[#c5a15b]/50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-[#f3efe5]">{place.name}</p>
                      {place.address && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#c8bba7]">
                          {place.address}
                        </p>
                      )}
                      {typeof place.rating === 'number' && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#c5a15b]">
                          <Star className="h-3 w-3 fill-[#c5a15b]" aria-hidden="true" />
                          {place.rating.toFixed(1)}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Self-contained Google Maps Platform location self-search powered by
 * @vis.gl/react-google-maps, Places API (New), and AdvancedMarkerElement.
 */
export function LocationMapSearch(props: LocationMapSearchProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="rounded-sm border border-amber-400/35 bg-amber-950/40 p-6 text-sm text-amber-100">
        Google Maps is not configured yet for this preview. Add{' '}
        <code className="rounded-sm bg-black/30 px-1.5 py-0.5 font-mono text-xs">
          VITE_GOOGLE_MAPS_API_KEY
        </code>{' '}
        in the app secrets to enable interactive location search.
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="US" libraries={['places', 'marker']}>
      <MapSearchInner {...props} />
    </APIProvider>
  );
}
