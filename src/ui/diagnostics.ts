/**
 * Diagnostics log: a small ring buffer of errors and odd input events, kept in
 * localStorage so a problem seen on a phone can be copied from Settings later
 * (the APK has no visible console). UI-only; never part of the save.
 */
import { signal } from '@preact/signals';

export interface DiagEntry {
  /** Epoch ms. */
  t: number;
  kind:
    'error' | 'rejection' | 'render' | 'tap-rescued' | 'tap-blocked' | 'tap-lost' | 'tap-effects';
  text: string;
}

export const DIAG_KEY = 'facet.diag';
export const DIAG_MAX = 40;

function readStored(): DiagEntry[] {
  try {
    const raw = globalThis.localStorage?.getItem(DIAG_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? (v as DiagEntry[]).slice(-DIAG_MAX) : [];
  } catch {
    return [];
  }
}

/** Newest last. */
export const diagLog = signal<readonly DiagEntry[]>(readStored());

/** The same text logged again within this window is not repeated (a per-frame error would flood it). */
const REPEAT_MS = 5000;

export function logDiag(kind: DiagEntry['kind'], text: string, now = Date.now()): void {
  const log = diagLog.peek();
  const last = log[log.length - 1];
  if (last && last.kind === kind && last.text === text && now - last.t < REPEAT_MS) return;
  const next = [...log, { t: now, kind, text: text.slice(0, 600) }].slice(-DIAG_MAX);
  diagLog.value = next;
  try {
    globalThis.localStorage?.setItem(DIAG_KEY, JSON.stringify(next));
  } catch {
    /* Storage full or blocked: the in-memory log still works. */
  }
}

export function clearDiag(): void {
  diagLog.value = [];
  try {
    globalThis.localStorage?.removeItem(DIAG_KEY);
  } catch {
    /* ignore */
  }
}

/** First lines of an error and its stack, for the log. */
export function describeError(e: unknown): string {
  if (e instanceof Error) {
    const stack = (e.stack ?? '').split('\n').slice(0, 4).join(' | ');
    return stack.includes(e.message) ? stack : `${e.name}: ${e.message} | ${stack}`;
  }
  return String(e);
}

/** "button.glint#glint" style name of an element, for the log. */
export function describeElement(el: Element | null): string {
  if (!el) return 'null';
  const parts: string[] = [];
  let cur: Element | null = el;
  for (let i = 0; cur && i < 3; i++, cur = cur.parentElement) {
    const id = (cur as HTMLElement).dataset?.testid;
    const cls =
      typeof cur.className === 'string' && cur.className
        ? `.${cur.className.trim().split(/\s+/).join('.')}`
        : '';
    parts.push(`${cur.tagName.toLowerCase()}${cls}${id ? `#${id}` : ''}`);
  }
  return parts.join(' < ');
}

/** Plain text for "Copy diagnostics". */
export function diagText(log: readonly DiagEntry[] = diagLog.peek()): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const lines = log.map((d) => `${new Date(d.t).toISOString()} ${d.kind} ${d.text}`);
  return [`Facet diagnostics (${log.length})`, ua, ...lines].join('\n');
}

let installed = false;

/** Record uncaught errors and rejections. Safe to call more than once. */
export function installDiagnostics(win: Window | undefined = globalThis.window): void {
  if (installed || !win) return;
  installed = true;
  win.addEventListener('error', (e) => logDiag('error', describeError(e.error ?? e.message)));
  win.addEventListener('unhandledrejection', (e) => logDiag('rejection', describeError(e.reason)));
}
