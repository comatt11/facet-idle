/**
 * Attune sequence look: per-realm palette, the gems that swirl (surface) and
 * bloom (realm), and the lab params. Pure, no DOM.
 *
 * Palettes are this package's own until E4 lands the elemental art palettes;
 * gem colours come from content, falling back to the E0 placeholder gems.
 */
import type { Content, GemDef, Rarity, RealmDef, RealmId } from '@facet/content';
import { RARITIES, REALM_FAMILY, REALMS, isElementalFamily } from '@facet/content';
import type { AttuneResult, GameState, QueuedPack } from '@facet/engine';
import { fixtureElementalGems } from '@facet/engine';

export interface RealmLook {
  /** Deep sky (top of the realm backdrop). */
  deep: string;
  /** Body colour: the realm flood and its title glow. */
  body: string;
  /** Highlight: sparks, rule line, Sigil rim. */
  light: string;
}

export const REALM_LOOK: Readonly<Record<RealmId, RealmLook>> = {
  fire: { deep: '#2a0703', body: '#ff5a1f', light: '#ffd27a' },
  water: { deep: '#03142e', body: '#1fa3ff', light: '#9be7ff' },
  ice: { deep: '#06202e', body: '#7fdcff', light: '#f0fbff' },
  nature: { deep: '#06200c', body: '#4fc25a', light: '#f2d14a' },
  sand: { deep: '#2a1806', body: '#d9a45a', light: '#f5dfb0' },
  metal: { deep: '#14171c', body: '#a7b1bd', light: '#e2b36b' },
};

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
    family: REALM_FAMILY[realm],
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
