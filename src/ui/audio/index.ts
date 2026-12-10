export type {
  AudioEngine,
  AudioOptions,
  AudioStatus,
  AudioContextLike,
  PlayOptions,
} from './audio';
export { createAudio } from './audio';
export { AudioProvider, useAudio } from './audio-context';
export { AudioControls } from './AudioControls';
export { AudioDebug } from './AudioDebug';
export type { ClipId } from './clips';
export { CLIPS, EVENT_CLIPS, EVENT_THROTTLE_MS, MUSIC_LOOP } from './clips';
export type { ClipSpec, Voice, Wave } from './synth';
export { renderClip, clipDuration } from './synth';
export type { BedInput, FireBed, FireGate, FireOptions, FireSound } from './fire';
export {
  BED_MAX_PER_S,
  FIRE_CLIPS,
  FIRE_GATE,
  bedVoice,
  createFireBed,
  createFireGate,
  useFireBed,
  FIRE_GAP_MS,
  IMPACT_CLIPS,
  createFireSound,
  firePlay,
  useFireSound,
} from './fire';
