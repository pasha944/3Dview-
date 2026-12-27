/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ResortAmbientAudio } from './audio/ambientAudio';
import { ActionDrawer, type ActionDrawerMode } from './components/ActionDrawer';
import type { ExploreInitialTab } from './components/ExploreHub';
import { GuestEntryModal } from './components/GuestEntryModal';
import { LoadingOverlay } from './components/LoadingOverlay';
import { Navigation } from './components/Navigation';
import { ScrollProgressRail } from './components/ScrollProgressRail';
import { StopOverlays } from './components/StopOverlays';
import { useGuestProfile } from './context/GuestProfileContext';
import { ResortEngine } from './three/ResortEngine';

const ExploreHub = lazy(() =>
  import('./components/ExploreHub').then((m) => ({ default: m.ExploreHub })),
);
import {
  JOURNEY_STAGES,
  type ExperienceId,
  type JourneyStageId,
  type LoadingState,
  type RoomId,
} from './three/types';

gsap.registerPlugin(ScrollTrigger);

function stageFromProgress(progress: number): JourneyStageId {
  for (const s of JOURNEY_STAGES) {
    if (progress >= s.range[0] && progress < s.range[1]) {
      return s.id;
    }
  }
  return 'destination';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ResortEngine | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const audioRef = useRef<ResortAmbientAudio | null>(null);

  const [loadState, setLoadState] = useState<LoadingState>({
    progress: 0,
    stage: 'Preparing arrival',
    ready: false,
  });
  const [loaderDismissed, setLoaderDismissed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeStage, setActiveStage] = useState<JourneyStageId>('arrival');
  const [selectedRoom, setSelectedRoom] = useState<RoomId>('deluxe');
  const [selectedExperience, setSelectedExperience] = useState<ExperienceId | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('pashas_resort_lite_3d_v1');
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      // ignore
    }
    const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
    return window.innerWidth < 768 || lowCores;
  });
  const [drawerMode, setDrawerMode] = useState<ActionDrawerMode>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [exploreLocId, setExploreLocId] = useState<string | undefined>(undefined);
  const [exploreTab, setExploreTab] = useState<ExploreInitialTab>('overview');
  const [exploreRoomId, setExploreRoomId] = useState<RoomId | undefined>(undefined);
  const [exploreOpenMapSearch, setExploreOpenMapSearch] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const { entryOpen } = useGuestProfile();
  const isModalBlocking = exploreOpen || (loaderDismissed && entryOpen) || drawerMode !== null;

  // Listen for Tier 1 & Tier 2 Google Maps Platform quota exhaustion events
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Initialize Three.js engine in isolated ref container (never re-created on React state updates)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new ResortEngine(mountEl, {
      initialLiteMode: liteMode,
      onLoadProgress: (state) => {
        setLoadState(state);
        if (state.ready) {
          window.setTimeout(() => setLoaderDismissed(true), 120);
        }
      },
      onWebGLUnavailable: () => {
        setWebglUnavailable(true);
        setLoadState({ progress: 100, stage: 'Editorial mode', ready: true });
        setLoaderDismissed(true);
      },
    });

    engineRef.current = engine;
    void engine.init();

    // Optional read-only diagnostics handle for inspecting real frame metrics
    (window as unknown as { __RESORT_DEBUG__?: unknown }).__RESORT_DEBUG__ = {
      getMetrics: () => engine.getMetrics(),
      setProgress: (p: number, instant?: boolean) => {
        const clamped = Math.max(0, Math.min(1, p));
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const targetY = clamped * maxScroll;
        if (lenisRef.current) {
          lenisRef.current.scrollTo(targetY, { immediate: true, force: true });
        } else {
          window.scrollTo({ top: targetY, behavior: 'auto' });
        }
        engine.setScrollProgress(clamped, instant);
        setScrollProgress(clamped);
        setActiveStage(stageFromProgress(clamped));
      },
      focusRoom: (room: RoomId, instant?: boolean) => {
        setSelectedRoom(room);
        engine.focusRoom(room, instant);
      },
    };

    return () => {
      engine.dispose();
      engineRef.current = null;
      delete (window as unknown as { __RESORT_DEBUG__?: unknown }).__RESORT_DEBUG__;
    };
  }, []);

  // Initialize Lenis smooth scroll & GSAP ScrollTrigger synced to the 3D camera curve
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    const updateProgressFromScroll = (rawProgress: number) => {
      const clamped = Math.max(0, Math.min(1, rawProgress));
      engineRef.current?.setScrollProgress(clamped);
      setScrollProgress(clamped);
      setActiveStage(stageFromProgress(clamped));
    };

    if (!reducedMotion) {
      const lenis = new Lenis({
        duration: 1.25,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.4,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', (e: { progress: number }) => {
        updateProgressFromScroll(e.progress);
        ScrollTrigger.update();
      });

      const onRaf = (time: number) => {
        lenis.raf(time);
        rafId = window.requestAnimationFrame(onRaf);
      };
      rafId = window.requestAnimationFrame(onRaf);
    } else {
      const onNativeScroll = () => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        updateProgressFromScroll(window.scrollY / maxScroll);
      };
      window.addEventListener('scroll', onNativeScroll, { passive: true });
      return () => window.removeEventListener('scroll', onNativeScroll);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      lenisRef.current?.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Clean up Web Audio on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  const handleJumpTo = useCallback((progress: number) => {
    engineRef.current?.clearFocusOverride();
    const clamped = Math.max(0, Math.min(1, progress));
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = clamped * maxScroll;

    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetY, { duration: 1.4 });
    } else {
      window.scrollTo({ top: targetY, behavior: 'auto' });
      engineRef.current?.setScrollProgress(clamped);
      setScrollProgress(clamped);
      setActiveStage(stageFromProgress(clamped));
    }
  }, []);

  const handleSelectRoom = useCallback((roomId: RoomId) => {
    setSelectedRoom(roomId);
    engineRef.current?.focusRoom(roomId);
  }, []);

  const handleSelectExperience = useCallback((expId: ExperienceId) => {
    setSelectedExperience(expId);
    engineRef.current?.focusExperience(expId);
  }, []);

  const handleToggleSound = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new ResortAmbientAudio();
    }
    const next = audioRef.current.toggle();
    setSoundEnabled(next);
  }, []);

  const handleToggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const next = !prev;
      engineRef.current?.setLiteMode(next);
      try {
        window.localStorage.setItem('pashas_resort_lite_3d_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Pause background 3D rendering & smooth scroll whenever any full overlay/modal covers the screen
  useEffect(() => {
    engineRef.current?.setPaused(isModalBlocking);
    const lenis = lenisRef.current;
    if (isModalBlocking) {
      lenis?.stop();
      document.body.style.overflow = 'hidden';
    } else {
      lenis?.start();
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isModalBlocking]);

  // Pre-warm the lazy ExploreHub bundle quietly after initial arrival settles
  useEffect(() => {
    if (!loaderDismissed) return;
    const t = window.setTimeout(() => {
      void import('./components/ExploreHub');
    }, 1200);
    return () => window.clearTimeout(t);
  }, [loaderDismissed]);

  const handleOpenExplore = useCallback(() => {
    setExploreLocId(undefined);
    setExploreTab('overview');
    setExploreRoomId(undefined);
    setExploreOpenMapSearch(false);
    setExploreOpen(true);
  }, []);

  const handleOpenMapSearch = useCallback(() => {
    setExploreLocId(undefined);
    setExploreTab('overview');
    setExploreRoomId(undefined);
    setExploreOpenMapSearch(true);
    setExploreOpen(true);
  }, []);

  const handleOpenLocation = useCallback(
    (locationId: string, tab: ExploreInitialTab = 'overview') => {
      setExploreLocId(locationId);
      setExploreTab(tab);
      setExploreRoomId(undefined);
      setExploreOpenMapSearch(false);
      setExploreOpen(true);
    },
    [],
  );

  const handleOpenRestaurants = useCallback(() => {
    setExploreLocId('kovalam-cliff');
    setExploreTab('restaurants');
    setExploreRoomId(undefined);
    setExploreOpenMapSearch(false);
    setExploreOpen(true);
  }, []);

  const handleBookAction = useCallback((roomId?: RoomId) => {
    setExploreLocId('kovalam-cliff');
    setExploreTab('hotel');
    setExploreRoomId(roomId);
    setExploreOpenMapSearch(false);
    setExploreOpen(true);
  }, []);

  const handleFindUsAction = useCallback(() => {
    setDrawerMode('location');
  }, []);

  const handleWhatsappAction = useCallback(() => {
    setDrawerMode('whatsapp');
  }, []);

  return (
    <div className="relative min-h-screen w-full bg-[#123c36] text-[#f3efe5]">
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="fixed inset-x-0 top-0 z-[70] border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Fixed full-viewport 3D canvas mount (isolated outside React HUD overlays) */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#123c36]"
        aria-hidden="true"
      />

      {/* Graceful editorial photography fallback if WebGL is unavailable */}
      {webglUnavailable && (
        <div
          className="fixed inset-0 z-0 bg-[#123c36]"
          aria-hidden="true"
        >
          <img
            src="/src/assets/images/resort_infinity_pool_1798259890854.jpg"
            alt="Luxury resort infinity pool at golden hour"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-55"
          />
        </div>
      )}

      {/* Zero-flash architectural loading experience with real progress */}
      <LoadingOverlay state={loadState} dismissed={loaderDismissed} />

      {/* Clean 3-zone floating navigation */}
      <Navigation
        activeStage={activeStage}
        scrolled={scrollProgress > 0.04}
        onJumpTo={handleJumpTo}
        onOpenExplore={handleOpenExplore}
        onOpenMap={handleOpenMapSearch}
        onBook={() => handleBookAction()}
      />

      {/* Semantic HTML scroll journey overlays aligned to the 3D camera path */}
      <main>
        <StopOverlays
          activeStage={activeStage}
          selectedRoom={selectedRoom}
          onSelectRoom={handleSelectRoom}
          selectedExperience={selectedExperience}
          onSelectExperience={handleSelectExperience}
          onExploreResort={handleOpenExplore}
          onOpenRestaurants={handleOpenRestaurants}
          onBook={handleBookAction}
          onFindUs={handleFindUsAction}
          onWhatsapp={handleWhatsappAction}
        />
      </main>

      {/* Bottom scroll progress rail, Lite 3D mode & optional Web Audio toggle */}
      <ScrollProgressRail
        progress={scrollProgress}
        activeStage={activeStage}
        soundEnabled={soundEnabled}
        liteMode={liteMode}
        onToggleSound={handleToggleSound}
        onToggleLiteMode={handleToggleLiteMode}
        onJumpTo={handleJumpTo}
      />

      {/* Entry guest & party member details modal */}
      <GuestEntryModal visible={loaderDismissed && entryOpen} />

      {/* Full-screen multi-location Explore, Booking, Restaurant Availability & Reviews Hub (lazy loaded) */}
      {exploreOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b231f] text-sm text-[#c8bba7]">
              Loading Explore Hub…
            </div>
          }
        >
          <ExploreHub
            open={exploreOpen}
            onClose={() => setExploreOpen(false)}
            initialLocationId={exploreLocId}
            initialTab={exploreTab}
            initialRoomId={exploreRoomId}
            openMapSearch={exploreOpenMapSearch}
          />
        </Suspense>
      )}

      {/* Working Find Us, Directions & Locations drawer */}
      <ActionDrawer
        mode={drawerMode}
        onClose={() => setDrawerMode(null)}
        onOpenLocation={handleOpenLocation}
        onOpenAllLocations={handleOpenExplore}
        onOpenMapSearch={handleOpenMapSearch}
      />
    </div>
  );
}
