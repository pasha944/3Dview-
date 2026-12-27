import { useEffect } from 'react';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Utensils,
  X,
} from 'lucide-react';
import {
  isConfiguredUrl,
  isConfiguredValue,
  resortConfig,
} from '../config/resortConfig';
import { RESORT_LOCATIONS, type ResortLocation } from '../data/destinations';

export type ActionDrawerMode = 'booking' | 'location' | 'whatsapp' | null;

interface ActionDrawerProps {
  mode: ActionDrawerMode;
  onClose: () => void;
  onOpenLocation: (locationId: string, tab?: 'overview' | 'hotel' | 'restaurants') => void;
  onOpenAllLocations: () => void;
  onOpenMapSearch: () => void;
}

export function ActionDrawer({
  mode,
  onClose,
  onOpenLocation,
  onOpenAllLocations,
  onOpenMapSearch,
}: ActionDrawerProps) {
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  if (!mode) return null;

  const hasPhone = isConfiguredValue(resortConfig.phone);
  const hasEmail = isConfiguredValue(resortConfig.email);
  const hasWhatsapp = isConfiguredUrl(resortConfig.whatsapp);
  const hasMaps = isConfiguredUrl(resortConfig.googleMaps);
  const hasBooking = isConfiguredUrl(resortConfig.bookingUrl);

  const handleSelectLoc = (
    loc: ResortLocation,
    tab: 'overview' | 'hotel' | 'restaurants',
  ) => {
    onClose();
    onOpenLocation(loc.id, tab);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#061513]/78 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${resortConfig.name} locations and contact`}
      onClick={onClose}
    >
      <div
        className="max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-t-sm border border-[#c8bba7]/22 bg-[#123c36] p-6 text-[#f3efe5] shadow-2xl sm:rounded-sm sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between gap-4 border-b border-[#f3efe5]/12 pb-5">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c5a15b]">
              {mode === 'booking'
                ? 'Reservations'
                : mode === 'whatsapp'
                  ? 'Direct Inquiry'
                  : `Find ${resortConfig.name}`}
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#f3efe5]">
              {mode === 'booking'
                ? 'Book a stay or table'
                : mode === 'whatsapp'
                  ? 'Reach our concierge desk'
                  : `Visit ${resortConfig.name}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-[#f3efe5]/20 text-[#f3efe5] hover:border-[#c5a15b]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-[#f3efe5]/85">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-sm border border-[#f3efe5]/12 bg-[#0b231f]/75 px-4 py-3 text-xs text-[#c8bba7]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              Check-in {resortConfig.openingInformation.checkIn} · Check-out{' '}
              {resortConfig.openingInformation.checkOut}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              {RESORT_LOCATIONS.length} destinations available
            </span>
          </div>

          {/* Interactive Google Maps Self-Search CTA */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMapSearch();
            }}
            className="flex w-full items-center justify-between gap-3 rounded-sm border border-[#c5a15b]/55 bg-[#0f302b] px-4 py-3.5 text-left transition-colors hover:border-[#c5a15b] hover:bg-[#164740]"
          >
            <div className="flex items-center gap-3">
              <MapPin className="h-5 w-5 shrink-0 text-[#c5a15b]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#f3efe5]">
                  Search any location on Google Maps
                </p>
                <p className="text-xs text-[#c8bba7]">
                  Type any city, landmark, hotel, or address to display live on the map
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#c5a15b]" aria-hidden="true" />
          </button>

          {/* All live resort destinations with working Google Maps, Stay & Dining buttons */}
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c5a15b]">
              Destinations & directions
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {RESORT_LOCATIONS.map((loc) => (
                <div
                  key={loc.id}
                  className="flex flex-col justify-between gap-3 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-4"
                >
                  <div className="space-y-1">
                    <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#c5a15b]">
                      {loc.region} · {loc.country}
                    </p>
                    <h3 className="font-display text-base font-bold text-[#f3efe5]">
                      {loc.name}
                    </h3>
                    <p className="text-xs leading-snug text-[#c8bba7]">{loc.city}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#f3efe5]/10 pt-3">
                    <a
                      href={loc.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-sm border border-[#f3efe5]/22 px-2.5 py-1.5 text-[11px] font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                    >
                      <MapPin className="h-3 w-3 text-[#c5a15b]" aria-hidden="true" />
                      <span>Maps</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleSelectLoc(loc, 'hotel')}
                      className="inline-flex items-center gap-1 rounded-sm bg-[#f3efe5] px-2.5 py-1.5 text-[11px] font-semibold text-[#123c36] hover:bg-[#c5a15b]"
                    >
                      <span>Book stay</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectLoc(loc, 'restaurants')}
                      className="inline-flex items-center gap-1 rounded-sm border border-[#c5a15b]/50 px-2.5 py-1.5 text-[11px] font-medium text-[#c5a15b] hover:bg-[#c5a15b] hover:text-[#141a18]"
                    >
                      <Utensils className="h-3 w-3" aria-hidden="true" />
                      <span>Tables</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optional direct contact details (shown only when real details are configured) */}
          {(hasPhone || hasEmail || hasWhatsapp) && (
            <dl className="space-y-2.5 border-t border-[#f3efe5]/12 pt-4 text-sm">
              {hasPhone && (
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 shrink-0 text-[#c5a15b]" aria-hidden="true" />
                  <a
                    href={`tel:${resortConfig.phone.replace(/\s+/g, '')}`}
                    className="underline decoration-[#c5a15b]/60 underline-offset-4 hover:text-[#c5a15b]"
                  >
                    {resortConfig.phone}
                  </a>
                </div>
              )}
              {hasEmail && (
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 shrink-0 text-[#c5a15b]" aria-hidden="true" />
                  <a
                    href={`mailto:${resortConfig.email}`}
                    className="underline decoration-[#c5a15b]/60 underline-offset-4 hover:text-[#c5a15b]"
                  >
                    {resortConfig.email}
                  </a>
                </div>
              )}
            </dl>
          )}

          {mode === 'whatsapp' && !hasWhatsapp && (
            <p className="rounded-sm border border-[#f3efe5]/12 bg-[#0b231f]/70 px-4 py-3 text-xs text-[#c8bba7]">
              Direct reservations and table bookings are open online right now inside{' '}
              <strong className="text-[#f3efe5]">Explore &amp; Book</strong>. You can
              manage or cancel stays and dining tables anytime under{' '}
              <strong className="text-[#f3efe5]">My bookings</strong>.
            </p>
          )}

          {/* Primary actions */}
          <div className="flex flex-col gap-2.5 border-t border-[#f3efe5]/12 pt-4 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAllLocations();
              }}
              className="btn-tactile flex-1 rounded-sm bg-[#f3efe5] px-5 py-3 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18]"
            >
              <span>Explore all {RESORT_LOCATIONS.length} locations</span>
              <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
            </button>

            {hasMaps && (
              <a
                href={resortConfig.googleMaps}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile rounded-sm border border-[#f3efe5]/30 px-5 py-3 text-sm font-medium text-[#f3efe5] hover:border-[#c5a15b]"
              >
                <span>Main Google Map</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {hasBooking && (
              <a
                href={resortConfig.bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile rounded-sm border border-[#f3efe5]/30 px-5 py-3 text-sm font-medium text-[#f3efe5] hover:border-[#c5a15b]"
              >
                <span>External booking</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            {hasWhatsapp && (
              <a
                href={resortConfig.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile rounded-sm border border-[#f3efe5]/30 px-5 py-3 text-sm font-medium text-[#f3efe5] hover:border-[#c5a15b]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
