import type { LoadingState } from '../three/types';
import { resortConfig } from '../config/resortConfig';

interface LoadingOverlayProps {
  state: LoadingState;
  dismissed: boolean;
}

export function LoadingOverlay({ state, dismissed }: LoadingOverlayProps) {
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 transition-opacity duration-700 ease-out sm:px-12 ${
        dismissed ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{ backgroundColor: '#123c36' }}
      aria-hidden={dismissed}
      role="status"
      aria-live="polite"
    >
      <div className="flex w-full max-w-5xl items-center justify-between text-xs tracking-[0.18em] text-[#c8bba7]/80">
        <span>{resortConfig.name}</span>
        <span className="tabular-nums">{state.progress}%</span>
      </div>

      {/* Minimalist architectural elevation emblem gradually resolving */}
      <div className="flex flex-col items-center gap-8 text-center">
        <div
          className="relative transition-transform duration-700 ease-out"
          style={{
            transform: `scale(${0.94 + (state.progress / 100) * 0.06})`,
            opacity: 0.4 + (state.progress / 100) * 0.6,
          }}
        >
          <svg
            width="160"
            height="84"
            viewBox="0 0 160 84"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Cantilevered roof line */}
            <line x1="12" y1="22" x2="148" y2="22" stroke="#c5a15b" strokeWidth="1.5" />
            <line x1="22" y1="28" x2="138" y2="28" stroke="#f3efe5" strokeWidth="1" strokeOpacity="0.55" />
            {/* Architectural columns */}
            <line x1="36" y1="28" x2="36" y2="62" stroke="#f3efe5" strokeWidth="1.2" strokeOpacity="0.8" />
            <line x1="58" y1="28" x2="58" y2="62" stroke="#f3efe5" strokeWidth="1.2" strokeOpacity="0.5" />
            <line x1="102" y1="28" x2="102" y2="62" stroke="#f3efe5" strokeWidth="1.2" strokeOpacity="0.5" />
            <line x1="124" y1="28" x2="124" y2="62" stroke="#f3efe5" strokeWidth="1.2" strokeOpacity="0.8" />
            {/* Stone terrace & reflective water lines */}
            <line x1="18" y1="62" x2="142" y2="62" stroke="#c8bba7" strokeWidth="1.5" />
            <line x1="42" y1="70" x2="118" y2="70" stroke="#c5a15b" strokeWidth="0.9" strokeOpacity="0.7" />
            <line x1="60" y1="76" x2="100" y2="76" stroke="#c8bba7" strokeWidth="0.7" strokeOpacity="0.45" />
          </svg>
        </div>

        <div className="space-y-2.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#f3efe5] sm:text-3xl">
            {resortConfig.name}
          </h1>
          <p className="text-sm text-[#c8bba7]">{state.stage}</p>
        </div>
      </div>

      {/* Real asset loading hairline progress indicator */}
      <div className="w-full max-w-sm space-y-3">
        <div className="relative h-px w-full overflow-hidden bg-[#f3efe5]/18">
          <div
            className="h-full origin-left bg-[#c5a15b] transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${Math.max(0.02, state.progress / 100)})` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] tracking-[0.14em] text-[#c8bba7]/70">
          <span>Preparing arrival</span>
          <span className="tabular-nums">{state.progress}%</span>
        </div>
      </div>
    </div>
  );
}
