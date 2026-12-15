/**
 * Element layers (E4, Elemental Realms). An elemental gem is made of its
 * element, not tinted by it: one animated inner layer sits on the same chunky
 * low-poly body. Flat shapes only (no defs, filters or clip paths), so a grid
 * of them costs what a grid of plain gems costs. Motion is CSS (element.css),
 * transform and opacity only, static in dense grids and under reduced motion.
 *
 * Every motif is drawn in a unit box around the apex and scaled by the cut's
 * core radius, so it stays inside the table on every cut.
 */
import type { ElementalFamily } from '@facet/content';
import { isElementalFamily, withRealmFamilies } from '@facet/content';
import type { CutGeometry, Point } from './cuts';
import { toPoints } from './cuts';

/** The element layer a gem shows, from its family (null for surface gems and relics). */
export function gemElement(gem: { family: string | null }): ElementalFamily | undefined {
  return isElementalFamily(gem.family) ? gem.family : undefined;
}

export function ElementLayer({ element, geom }: { element: ElementalFamily; geom: CutGeometry }) {
  const [ax, ay] = geom.apex;
  const r = geom.core;
  const at = `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) scale(${r.toFixed(2)})`;
  return (
    <g class={`gem__element gem__element--${element}`} data-element={element}>
      {MOTIFS[element](at, geom)}
    </g>
  );
}

type Motif = (at: string, geom: CutGeometry) => preact.JSX.Element;

/** Blaze: a live flame core. Three tongues flicker on their own phase over a white-hot heart. */
const blaze: Motif = (at) => (
  <g transform={at}>
    <ellipse cx="0" cy="0.25" rx="0.75" ry="0.6" fill="#ff3d00" fill-opacity="0.35" />
    <path
      class="el-flame el-flame--a"
      d="M0,0.8 C-0.75,0.7 -0.8,0 -0.35,-0.45 C-0.3,-0.1 -0.1,0 -0.05,-0.15 C-0.15,-0.6 0.05,-0.95 0.2,-1.1 C0.25,-0.7 0.8,-0.35 0.7,0.25 C0.62,0.62 0.35,0.8 0,0.8 Z"
      fill="#ff7a00"
      fill-opacity="0.78"
    />
    <path
      class="el-flame el-flame--b"
      d="M0,0.75 C-0.45,0.7 -0.5,0.2 -0.2,-0.15 C-0.12,0.1 0.02,0.12 0.05,-0.05 C0,-0.4 0.1,-0.6 0.22,-0.72 C0.3,-0.35 0.55,-0.1 0.48,0.3 C0.42,0.6 0.25,0.75 0,0.75 Z"
      fill="#ffc21a"
      fill-opacity="0.9"
    />
    <path
      class="el-flame el-flame--c"
      d="M0.02,0.7 C-0.22,0.66 -0.26,0.38 -0.1,0.15 C-0.02,0.3 0.08,0.28 0.1,0.12 C0.22,0.28 0.3,0.45 0.22,0.58 C0.16,0.66 0.1,0.7 0.02,0.7 Z"
      fill="#fffbe0"
    />
    <circle class="el-ember" cx="-0.5" cy="-0.6" r="0.07" fill="#ffd27a" />
    <circle class="el-ember el-ember--b" cx="0.55" cy="-0.35" r="0.05" fill="#ffd27a" />
  </g>
);

/** Torrent: clear water with caustic light rippling across it and a rising bubble. */
const torrent: Motif = (at) => (
  <g transform={at}>
    <g
      class="el-caustic"
      fill="none"
      stroke="#e8fbff"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        d="M-0.9,-0.35 C-0.55,-0.6 -0.25,-0.1 0.05,-0.35 C0.35,-0.6 0.6,-0.2 0.9,-0.4"
        stroke-width="0.12"
        stroke-opacity="0.75"
      />
      <path
        d="M-0.85,0.15 C-0.5,-0.1 -0.2,0.4 0.15,0.12 C0.45,-0.12 0.65,0.3 0.85,0.08"
        stroke-width="0.09"
        stroke-opacity="0.55"
      />
      <path
        d="M-0.6,0.6 C-0.3,0.42 -0.05,0.78 0.25,0.58 C0.45,0.45 0.55,0.65 0.65,0.55"
        stroke-width="0.07"
        stroke-opacity="0.4"
      />
    </g>
    <circle
      class="el-bubble"
      cx="0.3"
      cy="0.5"
      r="0.13"
      fill="none"
      stroke="#fff"
      stroke-width="0.06"
    />
    <circle
      class="el-bubble el-bubble--b"
      cx="-0.35"
      cy="0.6"
      r="0.08"
      fill="#fff"
      fill-opacity="0.7"
    />
  </g>
);

/** Rime: a frosted rim on the outline, a frost crystal inside, snow sparkle. */
const rime: Motif = (at, geom) => (
  <>
    <polygon
      points={toPoints(geom.outline)}
      class="el-frost-rim"
      fill="none"
      stroke="#f4fdff"
      stroke-width="3.5"
      stroke-opacity="0.7"
      stroke-dasharray="7 4 2 4"
      stroke-linejoin="round"
    />
    <g transform={at}>
      <g class="el-frost" stroke="#ffffff" stroke-linecap="round" stroke-opacity="0.85">
        {[0, 60, 120].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path d="M0,-0.85 L0,0.85" stroke-width="0.09" />
            <path
              d="M-0.2,-0.62 L0,-0.45 L0.2,-0.62 M-0.2,0.62 L0,0.45 L0.2,0.62"
              stroke-width="0.07"
              fill="none"
            />
          </g>
        ))}
      </g>
      <g class="el-snow" fill="#fff">
        <circle cx="-0.7" cy="-0.55" r="0.09" />
        <circle cx="0.62" cy="-0.2" r="0.07" />
        <circle cx="-0.3" cy="0.72" r="0.06" />
        <circle cx="0.5" cy="0.6" r="0.08" />
      </g>
    </g>
  </>
);

/** Bloom: leaf veins through the stone and a bud that opens while the gem idles. */
const bloom: Motif = (at) => (
  <g transform={at}>
    <g class="el-veins" fill="none" stroke="#1f5a12" stroke-linecap="round" stroke-opacity="0.55">
      <path d="M-0.15,0.95 C-0.05,0.3 0.05,-0.3 0.25,-0.95" stroke-width="0.1" />
      <path
        d="M-0.07,0.45 L-0.6,0.2 M-0.02,0.05 L-0.62,-0.25 M0.07,-0.35 L-0.35,-0.7 M-0.04,0.3 L0.55,0.1 M0.04,-0.1 L0.6,-0.35 M0.13,-0.5 L0.5,-0.75"
        stroke-width="0.065"
      />
    </g>
    <g transform="translate(0.05 0.55)">
      <g class="el-bud">
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="0"
            cy="-0.22"
            rx="0.13"
            ry="0.24"
            transform={`rotate(${deg})`}
            fill="#ffd84a"
            stroke="#b07a00"
            stroke-width="0.03"
          />
        ))}
        <circle r="0.1" fill="#ff8a3d" />
      </g>
    </g>
  </g>
);

/** Mirage: sand drifting through amber, with a heat shimmer rising. */
const mirage: Motif = (at) => (
  <g transform={at}>
    <g class="el-shimmer" fill="none" stroke="#fff4d6" stroke-linecap="round" stroke-opacity="0.45">
      <path d="M-0.7,0.35 q0.17,-0.12 0.35,0 t0.35,0 t0.35,0 t0.35,0" stroke-width="0.09" />
      <path d="M-0.55,-0.15 q0.15,-0.1 0.3,0 t0.3,0 t0.3,0 t0.3,0" stroke-width="0.07" />
    </g>
    <g class="el-grains" fill="#7a4a12" fill-opacity="0.7">
      {GRAINS.map(([x, y, s], i) => (
        <circle key={i} cx={x} cy={y} r={s} style={{ animationDelay: `${-i * 0.55}s` }} />
      ))}
    </g>
  </g>
);

const GRAINS: readonly (readonly [number, number, number])[] = [
  [-0.6, -0.5, 0.06],
  [-0.2, -0.7, 0.045],
  [0.3, -0.45, 0.055],
  [-0.45, 0.1, 0.05],
  [0.1, 0.0, 0.04],
  [0.55, 0.2, 0.06],
  [-0.15, 0.55, 0.05],
  [0.35, 0.65, 0.04],
];

/** Alloy: copper and gold bands in the bevel, and a mirror sheen sweeping the facets. */
const alloy: Motif = (at, geom) => {
  const minX = Math.min(...geom.outline.map((p) => p[0]));
  const maxX = Math.max(...geom.outline.map((p) => p[0]));
  const mid = geom.outline.map((p, i): Point => [
    (p[0] + geom.table[i]![0]) / 2,
    (p[1] + geom.table[i]![1]) / 2,
  ]);
  return (
    <>
      <polygon
        points={toPoints(mid)}
        fill="none"
        stroke="#d9804a"
        stroke-width="2.2"
        stroke-opacity="0.8"
        stroke-linejoin="round"
      />
      <polygon
        points={toPoints(geom.table)}
        fill="none"
        stroke="#ffd35a"
        stroke-width="1.6"
        stroke-opacity="0.9"
        stroke-linejoin="round"
      />
      {/* Mirror glint: two hard diagonal streaks, the polished-steel read at rest. */}
      <g transform={at} fill="#fff">
        <path d="M-0.55,0.75 L0.15,-0.75 L0.42,-0.75 L-0.28,0.75 Z" fill-opacity="0.45" />
        <path d="M-0.05,0.75 L0.6,-0.65 L0.7,-0.65 L0.05,0.75 Z" fill-opacity="0.35" />
      </g>
      <g class="el-sheen">
        {geom.facets.map((f, i) => {
          // Each facet lights in turn from left to right: a mirror glint sweep.
          const cx = f.points.reduce((s, p) => s + p[0], 0) / f.points.length;
          const t = (cx - minX) / Math.max(1, maxX - minX);
          return (
            <polygon
              key={i}
              points={toPoints(f.points)}
              style={{ animationDelay: `${(t * 0.9).toFixed(2)}s` }}
            />
          );
        })}
      </g>
    </>
  );
};

// Schema 8: every realm family uses its realm's motif.
const MOTIFS: Readonly<Record<ElementalFamily, Motif>> = withRealmFamilies({
  fire: blaze,
  water: torrent,
  ice: rime,
  nature: bloom,
  sand: mirage,
  metal: alloy,
});
