/**
 * Pixel-art miner sprite: 16×18 grid, facing right, three swing frames
 * (strike, raised, mid). Each frame becomes one <path> per colour so a sprite
 * is a handful of DOM nodes, not hundreds of rects.
 */

export const SPRITE_W = 16;
export const SPRITE_H = 18;

const PALETTE: Record<string, string> = {
  K: '#1a1428', // outline
  Y: '#ffc83d', // helmet
  y: '#d99a1e', // helmet shade / brim
  L: '#fff6b0', // lamp
  S: '#f2b48a', // skin
  s: '#c97c5a', // skin shade
  B: '#3d7bff', // overalls
  b: '#2c4fb8', // overalls shade
  O: '#5a3a26', // boots
  W: '#9a6232', // handle
  G: '#d5dcea', // pick head
  g: '#7f8aa3', // pick shade
  R: '#564a72', // rock ledge
  r: '#3a3150', // rock shade
};

/** Body without the working arm. Rows 16-17 are the rock ledge. */
const BODY = [
  '...KKKK.........',
  '..KYYYYK........',
  '.KYYYYYLK.......',
  '.KyyyyyyyK......',
  '..KSSSSKSK......',
  '..KSSSSSSK......',
  '...KsSSSK.......',
  '..KbBBBBK.......',
  '.KbbBBBBK.......',
  '.KbbBBBBK.......',
  '.KbbBBBBK.......',
  '..KbbbbK........',
  '..KbKKbK........',
  '..KbK.KbK.......',
  '.KOOK.KOOK......',
  '.KKKK.KKKK......',
  'rRRRRRRRRRRr....',
  '.rrrrrrrrrr.....',
];

/** Arm and pickaxe overlays per frame ('.' = leave the body pixel). */
const STRIKE = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '..............G.',
  '.............GGg',
  '.............GK.',
  '........BSWWWWK.',
  '.............GK.',
  '.............GG.',
  '..............Gg',
  '................',
  '................',
  '................',
  '................',
  '................',
];
const RAISED = [
  '.......gGGGGg...',
  '.........KWK....',
  '.........KWK....',
  '.........KWK....',
  '.........KWK....',
  '........KSSK....',
  '........BSK.....',
  '........B.......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];
const MID = [
  '................',
  '................',
  '...........g....',
  '............GG..',
  '...........W.GG.',
  '..........W...Gg',
  '.........W......',
  '........SS......',
  '........B.......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

export const FRAME_NAMES = ['strike', 'raised', 'mid'] as const;
export type FrameName = (typeof FRAME_NAMES)[number];

/** Pixel where the pick lands in the strike frame (sprite px), and where chips fly from. */
export const SPRITE_IMPACT = { x: 15, y: 12 };

function layer(base: readonly string[], over: readonly string[]): string[] {
  return base.map((row, y) => {
    const o = over[y] ?? '';
    let out = '';
    for (let x = 0; x < SPRITE_W; x++) {
      const c = o[x];
      out += c && c !== '.' ? c : (row[x] ?? '.');
    }
    return out;
  });
}

/** One path per colour: each pixel run on a row becomes `M x y h n v1 h-n z`. */
export function toPaths(rows: readonly string[]): { fill: string; d: string }[] {
  const byColor = new Map<string, string>();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x] ?? '.';
      let n = 1;
      while (row[x + n] === c) n++;
      if (c !== '.' && PALETTE[c]) {
        byColor.set(c, `${byColor.get(c) ?? ''}M${x} ${y}h${n}v1h-${n}z`);
      }
      x += n;
    }
  });
  return [...byColor].map(([c, d]) => ({ fill: PALETTE[c] ?? '#000', d }));
}

export const FRAMES: Record<FrameName, { fill: string; d: string }[]> = {
  strike: toPaths(layer(BODY, STRIKE)),
  raised: toPaths(layer(BODY, RAISED)),
  mid: toPaths(layer(BODY, MID)),
};
