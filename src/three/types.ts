import type { RoomCategoryConfig, ExperienceConfig } from '../config/resortConfig';

export type RoomId = RoomCategoryConfig['id'];
export type ExperienceId = ExperienceConfig['id'];

export type JourneyStageId =
  | 'arrival'
  | 'stay'
  | 'experiences'
  | 'water'
  | 'dining'
  | 'destination';

export interface JourneyStage {
  id: JourneyStageId;
  navLabel: string;
  progress: number;
  range: [number, number];
}

export const JOURNEY_STAGES: JourneyStage[] = [
  { id: 'arrival', navLabel: 'ARRIVAL', progress: 0.0, range: [0.0, 0.12] },
  { id: 'stay', navLabel: 'STAY', progress: 0.2, range: [0.12, 0.31] },
  { id: 'experiences', navLabel: 'EXPERIENCE', progress: 0.4, range: [0.31, 0.51] },
  { id: 'water', navLabel: 'DISCOVER', progress: 0.6, range: [0.51, 0.71] },
  { id: 'dining', navLabel: 'HOSPITALITY', progress: 0.8, range: [0.71, 0.9] },
  { id: 'destination', navLabel: 'RESERVE', progress: 1.0, range: [0.9, 1.01] },
];

export const PROGRESS_RAIL_STOPS: Array<{ label: string; progress: number; stage: JourneyStageId }> = [
  { label: 'ARRIVAL', progress: 0.0, stage: 'arrival' },
  { label: 'STAY', progress: 0.2, stage: 'stay' },
  { label: 'EXPERIENCE', progress: 0.4, stage: 'experiences' },
  { label: 'DISCOVER', progress: 0.6, stage: 'water' },
  { label: 'RESERVE', progress: 1.0, stage: 'destination' },
];

export interface LoadingState {
  progress: number; // 0..100 integer
  stage: string;
  ready: boolean;
}

export interface CameraFocusTarget {
  position: [number, number, number];
  lookAt: [number, number, number];
  mobilePosition: [number, number, number];
  mobileLookAt: [number, number, number];
}
