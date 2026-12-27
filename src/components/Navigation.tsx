import { useState } from 'react';
import { ArrowRight, MapPin, Menu, Users, X } from 'lucide-react';
import { resortConfig } from '../config/resortConfig';
import { useGuestProfile } from '../context/GuestProfileContext';
import type { JourneyStageId } from '../three/types';

interface NavigationProps {
  activeStage: JourneyStageId;
  scrolled: boolean;
  onJumpTo: (progress: number) => void;
  onOpenExplore: () => void;
  onOpenMap: () => void;
  onBook: () => void;
}

const NAV_ITEMS: Array<{ label: string; progress: number; match: JourneyStageId[] }> = [
  { label: 'Explore', progress: 0.0, match: ['arrival'] },
  { label: 'Stay', progress: 0.2, match: ['stay'] },
  { label: 'Experiences', progress: 0.4, match: ['experiences', 'water', 'dining'] },
  { label: 'Location', progress: 1.0, match: ['destination'] },
];

export function Navigation({
  activeStage,
  scrolled,
  onJumpTo,
  onOpenExplore,
  onOpenMap,
  onBook,
}: NavigationProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { guest, openEntryModal } = useGuestProfile();

  const handleNavClick = (item: (typeof NAV_ITEMS)[number]) => {
    setMenuOpen(false);
    if (item.label === 'Explore') {
      onOpenExplore();
    } else {
      onJumpTo(item.progress);
    }
  };

  return (
    <>
      <header
        className={`safe-top fixed inset-x-0 top-0 z-40 px-5 pb-3.5 transition-colors duration-300 sm:px-10 ${
          scrolled
            ? 'border-b border-[#f3efe5]/10 bg-[#0d2a25]/88'
            : 'bg-gradient-to-b from-[#0b231f]/75 via-[#0b231f]/32 to-transparent'
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onJumpTo(0);
            }}
            className="font-display shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-[#f3efe5] transition-opacity hover:opacity-80 sm:text-lg"
          >
            {resortConfig.name}
          </button>

          {/* Zone 2: 4 clean single-line text links */}
          <nav
            className="hidden items-center gap-8 md:flex"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map((item) => {
              const active = item.match.includes(activeStage);
              return (
                <button
                  key={item.label}
                  type="button"
                  data-active={active}
                  onClick={() => handleNavClick(item)}
                  className={`nav-link-editorial shrink-0 whitespace-nowrap text-sm font-medium transition-colors ${
                    active ? 'text-[#f3efe5]' : 'text-[#f3efe5]/78 hover:text-[#f3efe5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Map shortcut, party badge & primary booking action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenMap}
              title="Search any location on Google Maps"
              aria-label="Open Google Maps location search"
              className="hidden h-10 items-center gap-1.5 rounded-sm border border-[#f3efe5]/24 bg-[#0d2a25]/72 px-3 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b] md:inline-flex"
            >
              <MapPin className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              <span className="hidden lg:inline">Map</span>
            </button>

            <button
              type="button"
              onClick={openEntryModal}
              title={
                guest
                  ? `Party: ${guest.memberNames.join(', ')}`
                  : 'Save guest and party details for one-step booking'
              }
              className="hidden h-10 items-center gap-1.5 rounded-sm border border-[#f3efe5]/24 bg-[#0d2a25]/72 px-3 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] lg:inline-flex"
            >
              <Users className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
              <span className="whitespace-nowrap">
                {guest
                  ? `${guest.memberCount} ${guest.memberCount === 1 ? 'guest' : 'guests'}`
                  : 'Add party'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBook}
              className="btn-tactile shrink-0 rounded-sm bg-[#f3efe5] px-4 py-2 text-xs font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] sm:px-5 sm:py-2.5 sm:text-sm"
            >
              <span>Check availability</span>
              <ArrowRight className="btn-arrow hidden h-3.5 w-3.5 sm:inline-block" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-[#f3efe5]/25 bg-[#0d2a25]/85 text-[#f3efe5] md:hidden"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation overlay drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0f332e] px-6 py-8 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold tracking-tight text-[#f3efe5]">
              {resortConfig.name}
            </span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-[#f3efe5]/25 text-[#f3efe5]"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-6" aria-label="Mobile links">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="font-display border-b border-[#f3efe5]/12 pb-4 text-left text-3xl font-bold tracking-tight text-[#f3efe5] transition-colors hover:text-[#c5a15b]"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenMap();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-sm border border-[#c5a15b]/45 bg-[#0f302b] px-5 py-3 text-sm font-medium text-[#f3efe5]"
            >
              <MapPin className="h-4 w-4 text-[#c5a15b]" aria-hidden="true" />
              <span>Search locations on Google Maps</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                openEntryModal();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-sm border border-[#f3efe5]/24 px-5 py-3 text-sm font-medium text-[#f3efe5]"
            >
              <Users className="h-4 w-4 text-[#c5a15b]" aria-hidden="true" />
              <span>
                {guest
                  ? `Party details (${guest.memberCount} ${guest.memberCount === 1 ? 'member' : 'members'})`
                  : 'Add guest & party details'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onBook();
              }}
              className="btn-tactile w-full rounded-sm bg-[#c5a15b] px-5 py-3.5 text-sm font-semibold text-[#141a18]"
            >
              <span>Check availability</span>
              <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
            </button>
            <p className="text-center text-xs text-[#c8bba7]">{resortConfig.address}</p>
          </div>
        </div>
      )}
    </>
  );
}
