import * as THREE from 'three';
import type { CameraFocusTarget, ExperienceId, RoomId } from './types';

/**
 * Continuous scroll camera splines tuned independently for:
 * - Desktop (16:9 widescreen, leaving serene negative space on the left for editorial copy)
 * - Mobile (390px narrow portrait, keeping hero architecture centered cleanly above lower captions)
 */
const DESKTOP_POS_POINTS = [
  new THREE.Vector3(-3.8, 4.1, 49.5),  // 0.00 Stop 1: Grand Arrival entrance
  new THREE.Vector3(4.5, 4.6, 36.0),   // 0.12 Glide around east colonnade
  new THREE.Vector3(3.8, 3.6, 17.5),   // 0.21 Stop 2: Accommodation Wing (Deluxe / Suite)
  new THREE.Vector3(1.5, 5.2, 13.5),   // 0.32 Glide across central walkway
  new THREE.Vector3(-6.2, 3.8, 21.0),  // 0.42 Stop 3: Tropical Garden & Spa Pavilion
  new THREE.Vector3(-3.2, 4.5, 1.5),   // 0.52 Reveal toward Infinity Pool
  new THREE.Vector3(-12.2, 2.8, -5.2), // 0.62 Stop 4: Signature Infinity Pool
  new THREE.Vector3(-10.5, 3.0, -16.5),// 0.72 Approach Dining Pavilion
  new THREE.Vector3(-17.2, 2.9, -27.5),// 0.79 Stop 5: Dining & Hospitality Pavilion
  new THREE.Vector3(2.0, 4.8, -26.5),  // 0.90 Sweep along infinity edge
  new THREE.Vector3(11.4, 3.0, -10.2), // 1.00 Stop 6: Golden Hour Sunset Terrace & Fire Pit
];

const DESKTOP_LOOK_POINTS = [
  new THREE.Vector3(0.8, 2.9, 28.0),   // Arrival columns, canopy & reflecting basins
  new THREE.Vector3(16.0, 2.8, 16.0),
  new THREE.Vector3(19.5, 2.5, 11.2),  // Suite glass facades & interiors
  new THREE.Vector3(-2.5, 2.0, 6.0),
  new THREE.Vector3(-19.5, 1.9, 9.8),  // Spa pavilion & lotus pond
  new THREE.Vector3(0.0, 1.0, -16.0),
  new THREE.Vector3(2.2, 0.4, -19.5),  // Infinity pool water edge & ocean horizon
  new THREE.Vector3(-20.0, 1.9, -14.2),
  new THREE.Vector3(-21.2, 1.9, -13.5),// Dressed dining tables & warm pendants
  new THREE.Vector3(15.5, 1.5, -21.5),
  new THREE.Vector3(19.5, 1.2, -23.0), // Sunset fire bowl & golden horizon
];

const MOBILE_POS_POINTS = [
  new THREE.Vector3(0.0, 4.8, 56.0),   // Arrival framed cleanly above caption
  new THREE.Vector3(4.5, 5.0, 35.0),
  new THREE.Vector3(2.4, 4.0, 17.5),   // Accommodation Wing
  new THREE.Vector3(1.0, 5.4, 12.0),
  new THREE.Vector3(-6.2, 4.6, 25.0),  // Garden & Spa
  new THREE.Vector3(-2.0, 4.8, 3.0),
  new THREE.Vector3(0.0, 4.0, 1.5),    // Infinity Pool centered toward horizon
  new THREE.Vector3(-6.0, 3.8, -11.5),
  new THREE.Vector3(-16.8, 3.5, -30.5),// Dining Pavilion
  new THREE.Vector3(2.0, 5.2, -25.0),
  new THREE.Vector3(14.5, 3.8, -7.2),  // Golden Hour Sunset Terrace
];

const MOBILE_LOOK_POINTS = [
  new THREE.Vector3(0.0, 2.5, 28.0),
  new THREE.Vector3(14.0, 2.4, 15.0),
  new THREE.Vector3(18.5, 2.4, 11.8),
  new THREE.Vector3(0.0, 1.8, 4.0),
  new THREE.Vector3(-19.5, 1.6, 9.8),
  new THREE.Vector3(0.0, 0.9, -16.0),
  new THREE.Vector3(0.0, 0.3, -19.5),
  new THREE.Vector3(-20.0, 1.8, -14.5),
  new THREE.Vector3(-21.0, 1.8, -13.5),
  new THREE.Vector3(16.0, 1.2, -22.0),
  new THREE.Vector3(19.2, 1.2, -22.8),
];

export const desktopPosCurve = new THREE.CatmullRomCurve3(DESKTOP_POS_POINTS, false, 'catmullrom', 0.42);
export const desktopLookCurve = new THREE.CatmullRomCurve3(DESKTOP_LOOK_POINTS, false, 'catmullrom', 0.42);
export const mobilePosCurve = new THREE.CatmullRomCurve3(MOBILE_POS_POINTS, false, 'catmullrom', 0.42);
export const mobileLookCurve = new THREE.CatmullRomCurve3(MOBILE_LOOK_POINTS, false, 'catmullrom', 0.42);

/** Camera focus overrides when selecting a specific Accommodation category at Stop 2 */
export const ROOM_CAMERA_TARGETS: Record<RoomId, CameraFocusTarget> = {
  deluxe: {
    position: [5.2, 2.35, 14.5],
    lookAt: [18.0, 2.0, 12.0],
    mobilePosition: [3.2, 2.8, 16.2],
    mobileLookAt: [18.0, 2.0, 12.0],
  },
  premium: {
    position: [4.8, 6.2, 14.8],
    lookAt: [18.0, 5.7, 12.0],
    mobilePosition: [2.8, 6.5, 16.8],
    mobileLookAt: [18.0, 5.7, 12.0],
  },
  villa: {
    position: [13.5, 2.8, -1.8],
    lookAt: [24.8, 1.8, -2.0],
    mobilePosition: [10.8, 3.6, 1.2],
    mobileLookAt: [24.8, 1.8, -2.0],
  },
  family: {
    position: [11.2, 3.0, 26.8],
    lookAt: [24.0, 2.0, 22.0],
    mobilePosition: [8.8, 3.6, 28.5],
    mobileLookAt: [24.0, 2.0, 22.0],
  },
};

/** Camera focus targets when clicking an experience item at Stop 3 */
export const EXPERIENCE_CAMERA_TARGETS: Record<ExperienceId, CameraFocusTarget> = {
  pool: {
    position: [-12.2, 2.8, -5.2],
    lookAt: [2.2, 0.4, -19.5],
    mobilePosition: [0.0, 4.0, 1.5],
    mobileLookAt: [0.0, 0.3, -19.5],
  },
  garden: {
    position: [-6.2, 2.9, 21.0],
    lookAt: [-17.0, 1.2, 10.5],
    mobilePosition: [-4.8, 3.4, 23.0],
    mobileLookAt: [-17.5, 1.2, 10.8],
  },
  spa: {
    position: [-9.8, 2.5, 19.2],
    lookAt: [-20.8, 1.9, 9.6],
    mobilePosition: [-7.5, 3.2, 22.0],
    mobileLookAt: [-20.8, 1.9, 9.6],
  },
  lounge: {
    position: [-5.8, 2.6, 23.8],
    lookAt: [-13.5, 1.3, 17.2],
    mobilePosition: [-4.0, 3.2, 26.2],
    mobileLookAt: [-13.5, 1.3, 17.2],
  },
  dining: {
    position: [-17.2, 2.9, -27.5],
    lookAt: [-21.2, 1.9, -13.5],
    mobilePosition: [-16.8, 3.5, -30.5],
    mobileLookAt: [-21.0, 1.8, -13.5],
  },
  viewpoint: {
    position: [11.4, 3.0, -10.2],
    lookAt: [19.5, 1.2, -23.0],
    mobilePosition: [14.5, 3.8, -7.2],
    mobileLookAt: [19.2, 1.2, -22.8],
  },
};

/** Lighting & atmospheric color keyframe interpolation along scroll progress 0..1 */
export interface LightingPaletteState {
  zenith: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  fog: THREE.Color;
  keyIntensity: number;
  sunElevation: number;
  sunAzimuth: number;
}

const KEYFRAMES = [
  { t: 0.0, zenith: '#1b4958', horizon: '#ecc89e', sun: '#ffdca0', fog: '#c7c1b3', key: 2.75, elev: 0.34, az: 0.68 }, // Warm crisp sunrise
  { t: 0.25, zenith: '#1e5b72', horizon: '#e6d4b7', sun: '#ffe8c2', fog: '#c8ccca', key: 2.95, elev: 0.50, az: 0.78 }, // Clear morning suites
  { t: 0.48, zenith: '#1f576c', horizon: '#e3d5ba', sun: '#ffe7be', fog: '#c1c6be', key: 2.8, elev: 0.55, az: 0.42 },  // Lush garden midday
  { t: 0.65, zenith: '#18536a', horizon: '#ebd1a8', sun: '#ffdf9e', fog: '#c4c7c2', key: 2.9, elev: 0.40, az: 0.12 },  // Luminous infinity pool
  { t: 0.82, zenith: '#183349', horizon: '#dfa578', sun: '#ffba73', fog: '#9c8b7f', key: 2.05, elev: 0.22, az: -0.32 }, // Intimate dusk dining
  { t: 1.0, zenith: '#142a3d', horizon: '#e3905c', sun: '#ffa456', fog: '#9d7c6b', key: 1.95, elev: 0.15, az: -0.52 }, // Rich golden-hour terrace
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function sampleLightingPalette(t: number, out: LightingPaletteState): void {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (clamped >= KEYFRAMES[i].t && clamped <= KEYFRAMES[i + 1].t) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, k1.t - k0.t);
  const alpha = (clamped - k0.t) / span;
  const smooth = alpha * alpha * (3 - 2 * alpha);

  out.zenith.copy(_cA.set(k0.zenith)).lerp(_cB.set(k1.zenith), smooth);
  out.horizon.copy(_cA.set(k0.horizon)).lerp(_cB.set(k1.horizon), smooth);
  out.sun.copy(_cA.set(k0.sun)).lerp(_cB.set(k1.sun), smooth);
  out.fog.copy(_cA.set(k0.fog)).lerp(_cB.set(k1.fog), smooth);
  out.keyIntensity = THREE.MathUtils.lerp(k0.key, k1.key, smooth);
  out.sunElevation = THREE.MathUtils.lerp(k0.elev, k1.elev, smooth);
  out.sunAzimuth = THREE.MathUtils.lerp(k0.az, k1.az, smooth);
}
