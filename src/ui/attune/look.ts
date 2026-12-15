/**
 * Attune sequence look: per-realm palette, the gems that swirl (surface) and
 * bloom (realm), and the lab params. Pure, no DOM.
 *
 * Body and highlight colours come from E4's ELEMENT_PALETTES; gem colours come
 * from content, falling back to the E0 placeholder gems.
 */
import type { Content, GemDef, Rarity, RealmDef, RealmId } from '@facet/content';
import { RARITIES, REALM_FAMILIES, REALM_FAMILY, REALMS, isElementalFamily } from '@facet/content';
import type { AttuneResult, GameState, QueuedPack } from '@facet/engine';
import { fixtureElementalGems } from '@facet/engine';
import { ELEMENT_PALETTES } from '../art/fixtures';

export interface RealmLook {
  /** Deep sky (top of the realm backdrop). */
  deep: string;
  /** Body colour: the realm flood and its title glow. */
  body: string;
  /** Highlight: sparks, rule line, Sigil rim. */
  light: string;
}

/** Deep sky per realm (the backdrop top); E4 palettes have no backdrop tone. */
const REALM_DEEP: Readonly<Record<RealmId, string>> = {
  fire: '#2a0703',
  water: '#03142e',
  ice: '#06202e',
  nature: '#06200c',
  sand: '#2a1806',
  metal: '#14171c',
};

const hsl = ([h, s, l]: readonly [number, number, number], minL = 0): string =>
  `hsl(${h} ${s}% ${Math.max(l, minL)}%)`;

/** Body and highlight from E4's ELEMENT_PALETTES (body at >= 58% lightness so the flood and title glow read). */
export const REALM_LOOK: Readonly<Record<RealmId, RealmLook>> = Object.fromEntries(
  REALMS.map((r) => {
    const p = ELEMENT_PALETTES[REALM_FAMILY[r]];
    return [r, { deep: REALM_DEEP[r], body: hsl(p.body, 58), light: hsl(p.hi) }];
  }),
) as Record<RealmId, RealmLook>;

/** CSS custom properties for a realm (set on the overlay root). */
export const realmVars = (realm: RealmId): Record<string, string> => {
  const l = REALM_LOOK[realm];
  return { '--realm-deep': l.deep, '--realm-body': l.body, '--realm-light': l.light };
};

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The realm's content row, or a stand-in built from its ids. */
export function realmDef(content: Content, realm: RealmId): RealmDef {
  const def = content.realms.find((r) => r.id === realm);
  if (def) return def;
  return {
    id: realm,
    name: cap(realm),
    families: REALM_FAMILIES[realm],
    pairedFamily: 'ember',
    rule: 'burn',
    ruleName: '',
    ruleDescription: '',
    flavor: '',
  };
}

/** Player-facing family name ("Blaze"). */
export const familyLabel = (realm: RealmId): string => cap(REALM_FAMILY[realm]);

const rank = (r: Rarity): number => RARITIES.indexOf(r);

/**
 * Up to `n` gems for the realm bloom, one rarity step apart where possible,
 * best last (it lands on top). Placeholder gems until E1's catalog exists.
 */
export function realmGems(content: Content, realm: RealmId, n = 6): GemDef[] {
  const family = REALM_FAMILY[realm];
  const own = content.gems.filter((g) => g.family === family);
  const pool = own.length > 0 ? own : fixtureElementalGems(family);
  return spread(pool, n);
}

/**
 * Up to `n` surface gems for the swirl: owned ones first, spread over families
 * and rarities so the ring reads as "the whole collection".
 */
export function surfaceGems(content: Content, state: GameState | null, n = 12): GemDef[] {
  const surface = content.gems.filter((g) => g.family !== null && !isElementalFamily(g.family));
  const owned = state ? surface.filter((g) => g.id in state.collection) : [];
  const pool = owned.length >= n ? owned : surface;
  // Round-robin over families so every colour shows.
  const byFamily = new Map<string, GemDef[]>();
  for (const g of [...pool].sort((a, b) => rank(b.rarity) - rank(a.rarity))) {
    const list = byFamily.get(g.family!) ?? [];
    list.push(g);
    byFamily.set(g.family!, list);
  }
  const out: GemDef[] = [];
  const lists = [...byFamily.values()];
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++)
    for (const l of lists) {
      const g = l[i];
      if (g && out.length < n) out.push(g);
    }
  return out;
}

function spread(pool: readonly GemDef[], n: number): GemDef[] {
  const sorted = [...pool].sort((a, b) => rank(a.rarity) - rank(b.rarity));
  if (sorted.length <= n) return sorted;
  const out: GemDef[] = [];
  for (let i = 0; i < n; i++) out.push(sorted[Math.round((i * (sorted.length - 1)) / (n - 1))]!);
  return out;
}

// ---------------------------------------------------------------------------
// Lab: ?debug&lab=attune
// ---------------------------------------------------------------------------

export interface AttuneLabParams {
  realm: RealmId;
  from: RealmId | null;
  essence: number;
  prisms: number;
  firstVisit: boolean;
  /** The scripted first Elemental pack lands (AttuneResult.packs). */
  pack: boolean;
  /** Play a Sigil moment for this realm instead of the Attune sequence. */
  sigil: RealmId | null;
}

const asRealm = (v: string | null): RealmId | null =>
  v !== null && (REALMS as readonly string[]).includes(v) ? (v as RealmId) : null;

/**
 * ?debug&lab=attune: realm=fire, from=water (default surface), essence=N,
 * prisms=N, first=0|1, pack=0|1, sigil=<realm> (plays the Sigil moment).
 * The lab never touches the save: it only shows the overlays.
 */
export function attuneLabParams(search: string): AttuneLabParams | null {
  const q = new URLSearchParams(search);
  if (!q.has('debug') || q.get('lab') !== 'attune') return null;
  const num = (k: string, d: number): number => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : d;
  };
  return {
    realm: asRealm(q.get('realm')) ?? 'fire',
    from: asRealm(q.get('from')),
    essence: num('essence', 3),
    prisms: num('prisms', 60),
    firstVisit: q.get('first') !== '0',
    pack: q.get('pack') !== '0',
    sigil: asRealm(q.get('sigil')),
  };
}

/** The AttuneResult the lab plays. */
export function labResult(p: AttuneLabParams): AttuneResult {
  const pack: QueuedPack = { tier: 'elemental', seal: null, family: null, source: 'attune' };
  return {
    realm: p.realm,
    from: p.from,
    essence: p.essence,
    prismsReset: p.prisms,
    packs: p.pack ? [pack] : [],
    firstVisit: p.firstVisit,
  };
}
