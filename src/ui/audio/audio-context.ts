/** Preact context so screens (Settings, debug) reach the one AudioEngine. */
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { AudioEngine } from './audio';

const AudioContext_ = createContext<AudioEngine | null>(null);
export const AudioProvider = AudioContext_.Provider;
/** Null when audio was not installed (tests, SSR). Callers must tolerate null. */
export const useAudio = (): AudioEngine | null => useContext(AudioContext_);
