// Bundle budget for mid-range phones. Fails CI when dist JS exceeds the limit.
// Raise the limit deliberately, in a PR that says why.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = { js: 259, css: 40 }; // gzip, total per type. 255 -> 259: boosters from fragments (14-effect pool, forge overlay, glyphs, fragment meter, +4.3 KB). 253 -> 255: Shard tree expansion (PR 118) plus pack supply, Lustre and card steps (+2 KB together). 251 -> 253: R8 Collection and Realms UI (36 family palettes, catalogue index, realm summary, +1.9 KB). 223 -> 251: real gem text for all six realms (R1-R6, 600 gems; R6 Metal measured +4.7 KB per 100 gems, so the bump covers every content package at once instead of six conflicting edits). 221.5 -> 223: realms of 120 gems contract (R0: 30 families, 600 placeholder gems, 102 realm sets, +1 KB; R1-R6 real gem text will add more). 214 -> 221.5: hardpoint ults (H3: ult bar, six screen moments, stings, lab mock, +7.4 KB). 213.4 -> 214: realm balance (E9 part 2: realm card sources, Attune soft-lock fix, +0.4 KB). 213 -> 213.4: hardpoint art (H2: six new sprite sets, live motion, +0.7 KB). 200 -> 205: Elemental Realms UI (E5, PR 84). 205 -> 210: realm Mine visuals (E6, PR 88, about +5 KB). 210 -> 211: Sixth Star + Seventh Hardpoint (+0.7 KB). 211 -> 213: realms integration (E9: Auto-Refine panel, realm art wiring, +0.8 KB) and balance levers.
const dir = 'dist/assets';
const totals = { js: 0, css: 0 };
for (const f of readdirSync(dir)) {
  const ext = f.endsWith('.js') ? 'js' : f.endsWith('.css') ? 'css' : null;
  if (!ext) continue;
  const p = join(dir, f);
  if (!statSync(p).isFile()) continue;
  totals[ext] += gzipSync(readFileSync(p)).length;
}
let fail = false;
for (const k of Object.keys(LIMIT_KB)) {
  const kb = totals[k] / 1024;
  const ok = kb <= LIMIT_KB[k];
  if (!ok) fail = true;
  console.log(`${k}: ${kb.toFixed(1)} KB gzip (limit ${LIMIT_KB[k]} KB) ${ok ? 'OK' : 'OVER'}`);
}
process.exit(fail ? 1 : 0);
