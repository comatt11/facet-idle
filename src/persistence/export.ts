/**
 * Export / import encoding. Export is base64 of the JSON (UTF-8 safe). Import
 * accepts the base64 text or the raw JSON, with surrounding whitespace.
 */
import type { GameState } from '@facet/engine';

const toBase64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

const fromBase64 = (b64: string): string => {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

export const encodeExport = (json: string): string => toBase64(json);

/** Returns the JSON text, or null when the input is neither base64 nor JSON. */
export function decodeImport(encoded: string): string | null {
  const text = encoded.trim();
  if (text === '') return null;
  if (text.startsWith('{')) return text;
  const compact = text.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(compact)) return null;
  try {
    return fromBase64(compact);
  } catch {
    return null;
  }
}

/** The numbers the import confirmation shows next to the current save. */
export interface SaveSummary {
  playTimeS: number;
  uniqueGems: number;
  totalPacksOpened: number;
  refines: number;
  lastSeen: number;
  createdAt: number;
}

export const summarizeSave = (s: GameState): SaveSummary => ({
  playTimeS: s.stats.playTimeS,
  uniqueGems: Object.keys(s.collection).length,
  totalPacksOpened: s.stats.totalPacksOpened,
  refines: s.refines,
  lastSeen: s.lastSeen,
  createdAt: s.createdAt,
});
