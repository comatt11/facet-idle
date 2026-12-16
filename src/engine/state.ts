import type { Currency, PackTier } from '@facet/content';
import {
  CURRENCIES,
  EMPLACEMENT_TYPES,
  FOCUS_SOCKET_COUNT,
  HARDPOINT_COUNT,
  LODE_TUNING,
  PACK_TIERS,
} from '@facet/content';
import { seedState } from './rng';
import type {
  BoostersState,
  ArmoryState,
  AutomationSettings,
  BatteryState,
  ColossusState,
  CommissionsState,
  EmplacementsState,
  GameState,
  GlintState,
  LodeState,
  QueuedPack,
  RealmState,
  Records,
  RuleRunState,
  SocketsState,
  VolleyState,
} from './types';
import { SCHEMA_VERSION } from './types';

/** Depth-1 Plain lode with Plain previews. The start of every run, and the v1 -> v2 default. */
export function freshLode(): LodeState {
  return {
    depth: 1,
    hp: LODE_TUNING.baseHp,
    maxHp: LODE_TUNING.baseHp,
    trait: 'plain',
    upcoming: Array.from({ length: LODE_TUNING.previewCount }, () => 'plain' as const),
    skin: null,
    boss: null,
    farming: false,
    bossesCleared: 0,
  };
}

/** First Glint after 150 s of foreground time (expansion plan: one per 150 to 300 s). */
export const FIRST_GLINT_S = 150;

export const freshGlint = (): GlintState => ({
  nextInS: FIRST_GLINT_S,
  active: null,
  streak: 0,
  frenzyLeftS: 0,
});

export const freshRecords = (): Records => ({ bestDepth: 0, bossDepths: [], bestRunDust: 0 });

/** Phase 2: an empty ring with the start types unlocked. */
export const freshEmplacements = (): EmplacementsState => ({
  loadout: Array.from({ length: HARDPOINT_COUNT }, () => null),
  unlocked: ['gatling', 'railgun'],
});

/** Phase 2: per-run battery state. Every run starts with this. */
export const freshBattery = (): BatteryState => ({
  gatlingSpinS: 0,
  railgunInS: 0,
  ultCharge: [],
  ultTypes: [],
  ultLeftS: {},
  openSeen: 0,
});

/** Phase 2: no Colossus yet. */
export const freshColossus = (): ColossusState => ({
  count: 0,
  family: null,
  hp: 0,
  maxHp: 0,
  nextAt: null,
  runDustStart: 0,
});

/** Phase 2: automation perks run when owned unless switched off. */
export const defaultAutomation = (): AutomationSettings => ({
  foreman: true,
  quartermaster: true,
  autoChallenge: true,
  volley: true,
  autoRefine: true,
  autoRefineAt: 5,
});

/** Elemental Realms: on the surface, nothing unlocked. */
export const freshRealm = (): RealmState => ({
  current: null,
  attunes: 0,
  essence: 0,
  essenceEarned: 0,
  perks: [],
  sigils: [],
  sigilsPaid: [],
  visited: [],
  bossWins: [],
  cycleScoreBase: 0,
  cyclePrisms: 0,
  cycleRefines: 0,
  unlocked: false,
  seeds: [],
});

/** Elemental Realms: per-run rule state (E3). */
export const freshRules = (): RuleRunState => ({ burnStacks: 0, burnDps: 0, carry: 0 });

/** Turret expansion: no sockets open, nothing socketed. */
export const freshSockets = (): SocketsState => ({
  gems: Array.from({ length: FOCUS_SOCKET_COUNT }, () => null),
  open: Array.from({ length: FOCUS_SOCKET_COUNT }, () => false),
  rewarded: [],
});

/** Turret expansion: every type at Mark I. */
export const freshArmory = (): ArmoryState => ({
  marks: Object.fromEntries(EMPLACEMENT_TYPES.map((t) => [t, 1])) as ArmoryState['marks'],
});

/** Turret expansion: the Overcharge timer of a fresh run (first charge in 60 s). */
export const freshBoosters = (): BoostersState => ({
  dropFragments: 0,
  owned: [],
  offer: null,
  sinceLegendary: 0,
  colossiPaid: 0,
  bossDepthPaid: 0,
});

export const freshVolley = (): VolleyState => ({ nextInS: 60, activeForS: 0, charges: 0 });

export const freshCommissions = (): CommissionsState => ({
  dayKey: null,
  slots: [],
  crateClaimed: false,
  daysPlayed: 0,
});

const zeroBy = <K extends string>(keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** A fresh save. Real, not a stub: UI threads render against this. */
export function createInitialState(opts: { now?: number; seed?: number } = {}): GameState {
  const now = opts.now ?? 0;
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: now,
    lastSeen: now,
    incomeAtSave: 0,
    rng: seedState(opts.seed ?? now),
    currencies: zeroBy<Currency>(CURRENCIES),
    packQueue: [],
    collection: {},
    pity: zeroBy<PackTier>(PACK_TIERS),
    prismPerks: {},
    prismsEarnedFromScore: 0,
    refines: 0,
    achievements: [],
    trophiesClaimed: [],
    milestonesClaimed: [],
    records: freshRecords(),
    glint: freshGlint(),
    commissions: freshCommissions(),
    choices: [],
    wishlist: null,
    emplacements: freshEmplacements(),
    colossus: freshColossus(),
    sockets: freshSockets(),
    armory: freshArmory(),
    realm: freshRealm(),
    boosters: freshBoosters(),
    run: {
      elapsedS: 0,
      mines: 1,
      packsOpened: zeroBy<PackTier>(PACK_TIERS),
      unlockedTiers: ['rough'],
      upgrades: {},
      bonusSlotUsed: {},
      volley: freshVolley(),
      lode: freshLode(),
      battery: freshBattery(),
      rules: freshRules(),
    },
    settings: {
      audio: { muted: false, music: 0.6, effects: 0.8 },
      reducedMotion: null,
      haptics: true,
      automation: defaultAutomation(),
    },
    stats: {
      totalDustEarned: 0,
      totalPacksOpened: 0,
      totalTaps: 0,
      totalShardsEarned: 0,
      playTimeS: 0,
      bestRarityFound: 0,
      lodesBroken: 0,
      bossesBeaten: 0,
      glintsCaught: 0,
      sealedPacksOpened: 0,
      fusions: 0,
      colossiDefeated: 0,
      autoTurrets: 0,
      autoPacks: 0,
      volleysFired: 0,
      marksBought: 0,
      realmLodesBroken: 0,
      elementalPacksOpened: 0,
      seedsCollected: 0,
    },
  };
}

/** An unsealed queued pack. Tests, fixtures and drops build queue entries with this. */
export const queuedPack = (
  tier: PackTier,
  opts: Partial<Omit<QueuedPack, 'tier'>> = {},
): QueuedPack => ({ tier, seal: null, family: null, source: 'bought', ...opts });
