import { Volume2, VolumeX, Zap } from 'lucide-react';
import { PROGRESS_RAIL_STOPS, type JourneyStageId } from '../three/types';

interface ScrollProgressRailProps {
  progress: number;
  activeStage: JourneyStageId;
  soundEnabled: boolean;
  liteMode: boolean;
  onToggleSound: () => void;
  onToggleLiteMode: () => void;
  onJumpTo: (progress: number) => void;
}

export function ScrollProgressRail({
  progress,
  activeStage,
  soundEnabled,
  liteMode,
  onToggleSound,
  onToggleLiteMode,
  onJumpTo,
}: ScrollProgressRailProps) {
  return (
    <div
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-[#0b231f]/88 via-[#0b231f]/50 to-transparent px-5 pt-4 sm:px-10"
      aria-label="Resort journey progress"
    >
      <div className="mx-auto flex max-w-[1440px] items-end justify-between gap-3 sm:gap-4">
        {/* Progress rail & clickable stage labels */}
        <div className="flex flex-1 flex-col gap-2">
          <div className="hidden items-center justify-between gap-3 sm:flex">
            {PROGRESS_RAIL_STOPS.map((stop) => {
              const isCurrent =
                stop.stage === activeStage ||
                (stop.stage === 'water' && activeStage === 'dining');
              return (
                <button
                  key={stop.label}
                  type="button"
                  onClick={() => onJumpTo(stop.progress)}
                  className={`whitespace-nowrap text-[11px] font-medium tracking-[0.16em] transition-colors ${
                    isCurrent
                      ? 'text-[#f3efe5]'
                      : 'text-[#c8bba7]/65 hover:text-[#f3efe5]'
                  }`}
                >
                  {stop.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 sm:hidden">
            <span className="text-[11px] font-medium tracking-[0.16em] text-[#f3efe5]">
              {PROGRESS_RAIL_STOPS.find((s) => s.stage === activeStage)?.label ??
                (activeStage === 'dining' ? 'HOSPITALITY' : 'DISCOVER')}
            </span>
            <span className="tabular-nums text-[11px] text-[#c8bba7]/80">
              {Math.round(progress * 100)}%
            </span>
          </div>

          <div className="relative h-[2px] w-full overflow-hidden bg-[#f3efe5]/18">
            <div
              className="h-full origin-left bg-[#c5a15b]"
              style={{ transform: `scaleX(${Math.max(0.015, Math.min(1, progress))})` }}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Lite 3D speed toggle */}
          <button
            type="button"
            onClick={onToggleLiteMode}
            aria-pressed={liteMode}
            aria-label={liteMode ? 'Switch to Full 3D quality' : 'Switch to faster Lite 3D mode'}
            className={`btn-tactile shrink-0 rounded-sm border px-2.5 py-2 text-xs font-medium transition-colors sm:px-3 ${
              liteMode
                ? 'border-[#c5a15b]/60 bg-[#164740] text-[#c5a15b]'
                : 'border-[#f3efe5]/22 bg-[#0d2a25]/88 text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{liteMode ? 'Lite 3D' : 'Full 3D'}</span>
          </button>

          {/* Optional ambient Web Audio sound toggle (OFF by default) */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute ambient resort audio' : 'Play ambient resort audio'}
            className="btn-tactile shrink-0 rounded-sm border border-[#f3efe5]/22 bg-[#0d2a25]/88 px-2.5 py-2 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b] hover:text-[#c5a15b] sm:px-3"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Sound on' : 'Sound off'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
