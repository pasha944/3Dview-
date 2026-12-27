import { useState } from 'react';
import { ArrowRight, ExternalLink, MapPin, MessageCircle } from 'lucide-react';
import { isConfiguredUrl, resortConfig } from '../config/resortConfig';
import type { ExperienceId, JourneyStageId, RoomId } from '../three/types';

interface StopOverlaysProps {
  activeStage: JourneyStageId;
  selectedRoom: RoomId;
  onSelectRoom: (id: RoomId) => void;
  selectedExperience: ExperienceId | null;
  onSelectExperience: (id: ExperienceId) => void;
  onExploreResort: () => void;
  onOpenRestaurants: () => void;
  onBook: (roomId?: RoomId) => void;
  onFindUs: () => void;
  onWhatsapp: () => void;
}

function EditorialImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-end bg-gradient-to-br from-[#194c44] via-[#123c36] to-[#39261d] p-4 text-xs text-[#f3efe5]/80 ${className}`}
        role="img"
        aria-label={alt}
      >
        <span>{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

function lineClass(visible: boolean, delayMs: number): string {
  return `reveal-line ${visible ? 'reveal-line-visible' : 'reveal-line-hidden'}`;
}

export function StopOverlays({
  activeStage,
  selectedRoom,
  onSelectRoom,
  selectedExperience,
  onSelectExperience,
  onExploreResort,
  onOpenRestaurants,
  onBook,
  onFindUs,
  onWhatsapp,
}: StopOverlaysProps) {
  const confirmedRooms = resortConfig.rooms.filter((r) => r.confirmed !== false);
  const currentRoom =
    confirmedRooms.find((r) => r.id === selectedRoom) ?? confirmedRooms[0];

  const confirmedExperiences = resortConfig.experiences.filter(
    (e) => e.confirmed !== false,
  );

  const hasMaps = isConfiguredUrl(resortConfig.googleMaps);
  const hasWhatsapp = isConfiguredUrl(resortConfig.whatsapp);

  return (
    <div className="relative z-10 w-full">
      {/* ================================================================= */}
      {/* STOP 1 — THE GRAND ARRIVAL (0% -> 14%)                            */}
      {/* ================================================================= */}
      <section
        id="arrival"
        aria-label="Grand arrival"
        className="relative flex min-h-[100svh] items-end px-5 pb-24 pt-24 sm:items-center sm:px-10 sm:pb-20 sm:pt-24"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-t from-[#071815]/90 via-[#071815]/42 to-transparent sm:w-[58%] sm:bg-gradient-to-r sm:from-[#071815]/82 sm:via-[#071815]/42 sm:to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-[1440px]">
          <div className="max-w-xl space-y-4 sm:space-y-6">
            <p
              className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'arrival', 0)}`}
              style={{ transitionDelay: '80ms' }}
            >
              Grand arrival
            </p>

            <h1
              className={`font-display text-[clamp(2.2rem,5.2vw,4.65rem)] font-extrabold leading-[1.03] tracking-[-0.025em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'arrival', 1)}`}
              style={{ transitionDelay: '160ms' }}
            >
              {resortConfig.name}
            </h1>

            <p
              className={`max-w-md text-sm leading-relaxed text-[#f3efe5]/88 sm:text-lg ${lineClass(activeStage === 'arrival', 2)}`}
              style={{ transitionDelay: '260ms' }}
            >
              {resortConfig.tagline}
            </p>

            <div
              className={`flex flex-wrap items-center gap-2.5 pt-1 sm:gap-3 sm:pt-2 ${lineClass(activeStage === 'arrival', 3)}`}
              style={{ transitionDelay: '360ms' }}
            >
              <button
                type="button"
                onClick={onExploreResort}
                className="btn-tactile rounded-sm bg-[#f3efe5] px-4 py-2.5 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] sm:px-6 sm:py-3.5 sm:text-sm"
              >
                <span>Explore locations</span>
                <ArrowRight className="btn-arrow h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onBook()}
                className="btn-tactile rounded-sm border border-[#f3efe5]/42 bg-[#0c2622]/78 px-4 py-2.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b] sm:px-6 sm:py-3.5 sm:text-sm"
              >
                <span>Check availability</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STOP 2 — ARCHITECTURE & ACCOMMODATION (14% -> 34%)                */}
      {/* ================================================================= */}
      <section
        id="stay"
        aria-label="Architecture and accommodation"
        className="relative flex min-h-[100svh] items-end px-5 pb-24 pt-24 sm:items-center sm:px-10 sm:pb-20"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-t from-[#081b18]/88 via-[#081b18]/44 to-transparent sm:w-[58%] sm:bg-gradient-to-r sm:from-[#081b18]/84 sm:via-[#081b18]/48 sm:to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-[1440px]">
          <div className="max-w-lg space-y-6">
            <div className="space-y-2.5">
              <p
                className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'stay', 0)}`}
              >
                Architecture and accommodation
              </p>
              <h2
                className={`font-display text-[clamp(2rem,3.9vw,3.35rem)] font-bold leading-[1.06] tracking-[-0.02em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'stay', 1)}`}
                style={{ transitionDelay: '100ms' }}
              >
                Quiet suites shaped by stone, timber and morning light.
              </h2>
            </div>

            {/* Unobtrusive interactive accommodation category selector */}
            <div
              className="flex flex-wrap gap-2 border-y border-[#f3efe5]/14 py-3"
              role="tablist"
              aria-label="Accommodation categories"
            >
              {confirmedRooms.map((room) => {
                const active = currentRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectRoom(room.id)}
                    className={`rounded-sm px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
                      active
                        ? 'bg-[#f3efe5] text-[#123c36]'
                        : 'border border-[#f3efe5]/22 bg-[#0d2a25]/72 text-[#f3efe5]/84 hover:border-[#c5a15b] hover:text-[#f3efe5]'
                    }`}
                  >
                    {room.name}
                  </button>
                );
              })}
            </div>

            {currentRoom && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs tracking-[0.14em] text-[#c8bba7]">
                  <span>{currentRoom.label}</span>
                  <span aria-hidden="true">·</span>
                  <span>{resortConfig.name} collection</span>
                </div>

                <h3 className="font-display text-2xl font-bold text-[#f3efe5]">
                  {currentRoom.name}
                </h3>

                <p className="max-w-md text-sm leading-relaxed text-[#f3efe5]/85 sm:text-base">
                  {currentRoom.description}
                </p>

                {currentRoom.occupancy && (
                  <p className="text-xs text-[#c8bba7]">
                    Occupancy: <span className="text-[#f3efe5]">{currentRoom.occupancy}</span>
                  </p>
                )}

                {currentRoom.amenities && currentRoom.amenities.length > 0 && (
                  <p className="text-xs leading-relaxed text-[#c8bba7]">
                    {currentRoom.amenities.join(' · ')}
                  </p>
                )}

                <div className="flex items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onBook(currentRoom.id)}
                    className="btn-tactile rounded-sm bg-[#c5a15b] px-5 py-3 text-sm font-semibold text-[#141a18] hover:bg-[#f3efe5]"
                  >
                    <span>Check availability</span>
                    <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Compact vertical editorial detail glimpse on desktop */}
            <div className="hidden pt-2 sm:flex sm:items-center sm:gap-4">
              <div className="h-20 w-16 overflow-hidden rounded-sm border border-[#f3efe5]/18 bg-[#123c36]">
                <EditorialImage
                  src="/src/assets/images/resort_private_villa_1798259890681.jpg"
                  alt="Minimalist villa interior opening toward lush garden"
                  className="h-full w-full"
                />
              </div>
              <p className="max-w-[230px] text-xs leading-relaxed text-[#c8bba7]">
                Selecting a category smoothly glides the camera to its pavilion across the grounds.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STOP 3 — RESORT EXPERIENCES (Asymmetrical Editorial, 34% -> 54%)  */}
      {/* ================================================================= */}
      <section
        id="experiences"
        aria-label="Resort experiences"
        className="relative flex min-h-[100svh] items-center px-5 pb-24 pt-24 sm:px-10 sm:pt-28"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081b18]/86 via-[#081b18]/50 to-[#081b18]/26 sm:bg-gradient-to-r sm:from-[#081b18]/86 sm:via-[#081b18]/52 sm:to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto grid w-full max-w-[1440px] grid-cols-1 items-end gap-10 lg:grid-cols-12 lg:items-center">
          {/* Left editorial headline + navigable list */}
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-2.5">
              <p
                className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'experiences', 0)}`}
              >
                The resort experiences
              </p>
              <h2
                className={`font-display text-[clamp(2rem,3.8vw,3.3rem)] font-bold leading-[1.06] tracking-[-0.02em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'experiences', 1)}`}
                style={{ transitionDelay: '100ms' }}
              >
                Connected spaces for slow mornings and warm evenings.
              </h2>
            </div>

            <div className="divide-y divide-[#f3efe5]/14 border-y border-[#f3efe5]/14">
              {confirmedExperiences.map((exp, index) => {
                const active = selectedExperience === exp.id;
                return (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => onSelectExperience(exp.id)}
                    className="group flex w-full items-center justify-between gap-4 py-2.5 text-left transition-colors sm:py-3.5"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2.5">
                        <span className="tabular-nums text-[11px] text-[#c5a15b]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`font-display text-sm font-bold transition-colors sm:text-lg ${
                            active ? 'text-[#c5a15b]' : 'text-[#f3efe5] group-hover:text-[#c5a15b]'
                          }`}
                        >
                          {exp.title}
                        </span>
                      </div>
                      <p className="pl-6 text-[11px] leading-snug text-[#c8bba7]/88 sm:text-sm">
                        {exp.description}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#c8bba7] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#c5a15b]"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right asymmetrical architectural imagery collage */}
          <div className="hidden gap-5 lg:col-span-6 lg:col-start-7 lg:grid lg:grid-cols-12">
            <div className="col-span-7 overflow-hidden rounded-sm border border-[#f3efe5]/14 bg-[#0d2a25] shadow-xl">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <EditorialImage
                  src="/src/assets/images/resort_infinity_pool_1798259890854.jpg"
                  alt="Infinity swimming pool lined with travertine stone at sunrise"
                  className="h-full w-full transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-xs text-[#c8bba7]">
                <span>Infinity Pool</span>
                <span>Water and horizon</span>
              </div>
            </div>

            <div className="col-span-5 mt-14 overflow-hidden rounded-sm border border-[#f3efe5]/14 bg-[#0d2a25] shadow-xl">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <EditorialImage
                  src="/src/assets/images/resort_garden_spa_1798259891085.jpg"
                  alt="Timber spa pavilion beside a lotus reflecting pond"
                  className="h-full w-full transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-xs text-[#c8bba7]">
                <span>Spa Pavilion</span>
                <span>Garden walk</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STOP 4 — NATURE, WATER & ATMOSPHERE (54% -> 72%)                  */}
      {/* ================================================================= */}
      <section
        id="water"
        aria-label="Nature, water and atmosphere"
        className="relative flex min-h-[100svh] items-end px-5 pb-28 pt-24 sm:px-10 sm:pb-28"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071815]/86 via-[#071815]/32 to-transparent sm:bg-[radial-gradient(ellipse_75%_65%_at_18%_92%,rgba(7,24,21,0.86)_0%,rgba(7,24,21,0.42)_48%,transparent_80%)]"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-[1440px]">
          <div className="max-w-lg space-y-3.5">
            <p
              className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'water', 0)}`}
            >
              Nature, water and atmosphere
            </p>
            <h2
              className={`font-display text-[clamp(2rem,4vw,3.5rem)] font-bold leading-[1.06] tracking-[-0.02em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'water', 1)}`}
              style={{ transitionDelay: '100ms' }}
            >
              Still water meeting sky, breeze and light.
            </h2>
            <p
              className={`max-w-md text-sm leading-relaxed text-[#f3efe5]/84 sm:text-base ${lineClass(activeStage === 'water', 2)}`}
              style={{ transitionDelay: '200ms' }}
            >
              Sunlight shifts gently across honed travertine, palm fronds, and the deep teal infinity surface as you move through the afternoon.
            </p>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STOP 5 — DINING & HOSPITALITY (72% -> 88%)                        */}
      {/* ================================================================= */}
      <section
        id="dining"
        aria-label="Dining and hospitality"
        className="relative flex min-h-[100svh] items-end px-5 pb-24 pt-24 sm:items-center sm:px-10"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-t from-[#081b18]/88 via-[#081b18]/44 to-transparent sm:w-[56%] sm:bg-gradient-to-r sm:from-[#081b18]/84 sm:via-[#081b18]/46 sm:to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-[1440px]">
          <div className="max-w-md space-y-5">
            <p
              className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'dining', 0)}`}
            >
              Dining and hospitality
            </p>
            <h2
              className={`font-display text-[clamp(2rem,3.6vw,3.15rem)] font-bold leading-[1.07] tracking-[-0.02em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'dining', 1)}`}
              style={{ transitionDelay: '100ms' }}
            >
              Gathered around warmth, craft and open water views.
            </h2>
            <p
              className={`text-sm leading-relaxed text-[#f3efe5]/86 sm:text-base ${lineClass(activeStage === 'dining', 2)}`}
              style={{ transitionDelay: '200ms' }}
            >
              {resortConfig.diningNote}
            </p>

            <div className="overflow-hidden rounded-sm border border-[#f3efe5]/16 bg-[#0d2a25] sm:max-w-[320px]">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <EditorialImage
                  src="/src/assets/images/resort_dining_pavilion_1798259891249.jpg"
                  alt="Open-air resort dining pavilion with glowing glass pendant lights"
                  className="h-full w-full"
                />
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenRestaurants}
                className="btn-tactile rounded-sm bg-[#f3efe5] px-5 py-3 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] sm:text-sm"
              >
                <span>Check restaurant availability</span>
                <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* STOP 6 — FINAL DESTINATION & FOOTER (88% -> 100%)                 */}
      {/* ================================================================= */}
      <section
        id="destination"
        aria-label="Final destination and contact"
        className="relative flex min-h-[100svh] flex-col justify-between px-5 pb-20 pt-24 sm:px-10 sm:pb-20 sm:pt-28"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081b18]/92 via-[#081b18]/48 to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto my-auto w-full max-w-[1440px]">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
            <div className="max-w-xl space-y-5 lg:col-span-7">
              <p
                className={`text-xs font-medium tracking-[0.2em] text-[#c5a15b] ${lineClass(activeStage === 'destination', 0)}`}
              >
                Golden hour terrace
              </p>

              <h2
                className={`font-display text-[clamp(2.35rem,5vw,4.35rem)] font-extrabold leading-[1.03] tracking-[-0.025em] text-[#f3efe5] [text-wrap:balance] ${lineClass(activeStage === 'destination', 1)}`}
                style={{ transitionDelay: '100ms' }}
              >
                Your escape starts here.
              </h2>

              <p
                className={`max-w-md text-base leading-relaxed text-[#f3efe5]/88 sm:text-lg ${lineClass(activeStage === 'destination', 2)}`}
                style={{ transitionDelay: '200ms' }}
              >
                Discover a place to slow down, reconnect and experience something memorable.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onBook()}
                  className="btn-tactile rounded-sm bg-[#f3efe5] px-6 py-3.5 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18]"
                >
                  <span>Check availability</span>
                  <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onFindUs}
                  className="btn-tactile rounded-sm border border-[#f3efe5]/42 bg-[#0c2622]/75 px-6 py-3.5 text-sm font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Find us</span>
                </button>
              </div>
            </div>

            {/* Contact & directions column */}
            <div className="space-y-5 rounded-sm border border-[#f3efe5]/16 bg-[#0a211d]/78 p-5 sm:p-7 lg:col-span-5">
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-[11px] tracking-[0.14em] text-[#c8bba7]/80">Destinations</dt>
                  <dd className="mt-0.5 text-[#f3efe5]">{resortConfig.address}</dd>
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  <div>
                    <dt className="text-[11px] tracking-[0.14em] text-[#c8bba7]/80">Check-in</dt>
                    <dd className="mt-0.5 text-[#f3efe5]">
                      {resortConfig.openingInformation.checkIn}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] tracking-[0.14em] text-[#c8bba7]/80">Check-out</dt>
                    <dd className="mt-0.5 text-[#f3efe5]">
                      {resortConfig.openingInformation.checkOut}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] tracking-[0.14em] text-[#c8bba7]/80">Reception</dt>
                    <dd className="mt-0.5 text-[#c8bba7]">
                      {resortConfig.openingInformation.receptionHours}
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-3">
                {hasMaps ? (
                  <a
                    href={resortConfig.googleMaps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile rounded-sm border border-[#c8bba7]/35 px-4 py-2.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                  >
                    <span>Open in Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onFindUs}
                    className="btn-tactile rounded-sm border border-[#c8bba7]/35 px-4 py-2.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Directions &amp; maps</span>
                  </button>
                )}

                {hasWhatsapp ? (
                  <a
                    href={resortConfig.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile rounded-sm border border-[#c8bba7]/35 px-4 py-2.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenRestaurants}
                    className="btn-tactile rounded-sm border border-[#c8bba7]/35 px-4 py-2.5 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]"
                  >
                    <span>Reserve dining</span>
                    <ArrowRight className="btn-arrow h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <footer className="relative mx-auto mt-16 flex w-full max-w-[1440px] flex-col items-start justify-between gap-2 border-t border-[#f3efe5]/14 pt-6 text-xs text-[#c8bba7]/82 sm:flex-row sm:items-center">
          <p>© 2026 {resortConfig.name}. All rights reserved.</p>
          <p>{resortConfig.address}</p>
        </footer>
      </section>
    </div>
  );
}
