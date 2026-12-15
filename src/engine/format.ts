/** Number formatting for the HUD. Shared so every screen shows Dust the same way. */
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/**
 * < 1e6: plain integer with thousands separators.
 * >= 1e6: 3 significant figures with suffix (1.00M, 2.50B).
 * Past the suffix table: scientific (1.20e40).
 */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const abs = Math.abs(n);
  if (abs < 1e6) return Math.floor(n).toLocaleString('en-US');
  let exp = Math.floor(Math.log10(abs) / 3);
  if (exp >= SUFFIXES.length) return n.toExponential(2).replace('e+', 'e');
  let mantissa = n / 10 ** (exp * 3);
  // Three significant figures: 1.23M, 12.3M, 123M. Rounding up to 1000 rolls over to the next suffix.
  if (Math.abs(mantissa) >= 999.5 && exp + 1 < SUFFIXES.length) {
    exp += 1;
    mantissa = n / 10 ** (exp * 3);
  }
  const digits = Math.abs(mantissa) < 10 ? 2 : Math.abs(mantissa) < 100 ? 1 : 0;
  return mantissa.toFixed(digits) + SUFFIXES[exp];
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
}
