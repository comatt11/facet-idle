/**
 * The store is the one object the UI talks to (WP0 contract):
 *   state   : readonly signal of GameState. Never mutate it from the UI.
 *   derived : readonly signals computed from state and content.
 *   actions : the only way to change state.
 *   events  : juice hooks (sound, particles) and UI notifications.
 *   content : the validated catalog the store was created with.
 *
 * WP2: every action is implemented here. State is replaced, never mutated in
 * place: `edit` shallow-copies the containers an action may touch and commits
 * the result to the signal once.
 */
import type { ReadonlySignal } from '@preact/signals-core';
import { computed, signal } from '@preact/signals-core';
import type { Content, GemDef, PackTier, Rarity } from '@facet/content';
import { assertValidContent, LUCK_POINT_CAP, PACK_TIERS, RARITIES, REALMS } from '@facet/content';
import type { GameActions } from './actions';
import type { Mods, TurretFire } from './economy';
import {
  canRefine as scoreAllowsRefine,
  collectionScore,
  completedSets,
  realmScore,
  turretFire,
  craftCost,
  gemById,
  incomePerSecond,
  isTierUnlocked,
  mineCost,
  packCost,
  packPrice,
  packsAhead,
  packsBoughtThisRun,
  packSupplyDebt,
  isSupplyTier,
  perkLevel,
  refinePrisms,
  seamsFor,
  shatterShards,
  tapDust,
  tiersMeetingUnlock,
  upgradeCost,
  upgradeLevel,
} from './economy';
import { ActionError } from './errors';
import type { EventEmitter } from './events';
import { createEmitter } from './events';
import type { PackRoll } from './packs';
import { bestRarity, rollPack } from './packs';
import { createRng } from './rng';
import { createInitialState, freshBattery, freshLode, freshRules, freshVolley } from './state';
import { batteryView } from './battery';
import { computeMods } from './mods';
import {
  FAMILY_COMPLETE_KEYS,
  GEODE_INCOME_SECONDS,
  RARITY_RANK,
  REROLL_KEY_COST,
  TIER_UNLOCKED_AFTER_FIRST_REFINE,
  PACK_SUPPLY,
} from './tuning';
import type {
  ArmoryView,
  AttuneResult,
  BatteryView,
  BulkOpen,
  ColossusView,
  EmplacementView,
  GameState,
  Goal,
  LodeView,
  OfflineResult,
  OpenResult,
  QueuedPack,
  RealmView,
  RefineResult,
  RevealedCard,
  RunState,
} from './types';
import { formatNumber } from './format';
import type { ActionEvent, SystemContext } from './systems';
import { SYSTEMS } from './systems';
import { chooseGem } from './systems/choice';
import { colossusView } from './systems/colossus';
import { claimCommission, claimCommissionCrate, rollCommissions } from './systems/commissions';
import { emplacementView, fireUlt, setHardpoint, unlockEmplacement } from './systems/emplacements';
import { catchGlint } from './systems/glint';
import { nextGoals } from './systems/goals';
import { challengeBoss, lodeView } from './systems/lode';
import { cardStep, makeRadiant } from './systems/radiant';
import { claimMilestone, claimTrophy, renown } from './systems/trophies';
import { armoryView, buyMark } from './systems/armory';
import { setSocket } from './systems/sockets';
import { fireVolley } from './systems/volley';
import {
  AUTO_REFINE_CHECK_S,
  autoRefineDue,
  buyEssencePerk,
  planAttune,
  realmView,
} from './systems/realm';
import { collectSeeds } from './systems/realm-rules';

export interface Derived {
  /** Dust per second after every multiplier. */
  incomePerSecond: ReadonlySignal<number>;
  collectionScore: ReadonlySignal<number>;
  uniqueGems: ReadonlySignal<number>;
  /** Fraction of the 30-point luck cap in use, 0..1. */
  luckPoints: ReadonlySignal<number>;
  canRefine: ReadonlySignal<boolean>;
  /** Prisms a Refine would grant right now. */
  refinePreview: ReadonlySignal<number>;
  /** Effective price per tier after discounts. */
  packPrice: ReadonlySignal<Record<PackTier, number>>;
  /** Best rarity rolled for the pack at the head of the queue, for the pre-roll tell. Null if empty. */
  nextPackTell: ReadonlySignal<Rarity | null>;
  /** Turret fire for the Mine screen: shots/s per turret, bolts, crits, Overcharge. Drives the on-screen fire rate. */
  turretFire: ReadonlySignal<TurretFire>;
  /** The breakable Mine gem: HP fraction, damage per second, boss readiness. */
  lode: ReadonlySignal<LodeView>;
  /** Next-up strip goals, best first. */
  nextGoals: ReadonlySignal<Goal[]>;
  /** Renown from claimed trophies as a fraction (0.12 = +12% Dust). */
  renown: ReadonlySignal<number>;
  /** Phase 2: the hardpoint ring (open slots, loadout strengths, unlocks). */
  emplacements: ReadonlySignal<EmplacementView>;
  /** Phase 2: the Colossus HP bar. */
  colossus: ReadonlySignal<ColossusView>;
  /**
   * Turret expansion: the basic battery (rank, true fire rate, bolts, crits,
   * heat, Volley, sockets, lode-damage chain). The renderer's one input.
   */
  battery: ReadonlySignal<BatteryView>;
  /** Turret expansion: Armory Marks per hardpoint type. */
  armory: ReadonlySignal<ArmoryView>;
  /** Elemental Realms: unlock progress, gates, Essence, perks, rule strengths, Seeds. */
  realm: ReadonlySignal<RealmView>;
}

export interface GameStore {
  readonly state: ReadonlySignal<GameState>;
  readonly derived: Derived;
  readonly actions: GameActions;
  readonly events: EventEmitter;
  readonly content: Content;
}

export interface StoreOptions {
  content: Content;
  initial?: GameState;
  /** Clock, injectable for tests and the simulator. Defaults to Date.now. */
  now?: () => number;
}

/** Shallow-copy every container an action may write so the previous state stays intact. */
function draft(s: GameState): GameState {
  return {
    ...s,
    rng: { s: [...s.rng.s], counter: s.rng.counter },
    currencies: { ...s.currencies },
    packQueue: [...s.packQueue],
    collection: { ...s.collection },
    pity: { ...s.pity },
    prismPerks: { ...s.prismPerks },
    achievements: [...s.achievements],
    trophiesClaimed: [...s.trophiesClaimed],
    milestonesClaimed: [...s.milestonesClaimed],
    records: { ...s.records, bossDepths: [...s.records.bossDepths] },
    glint: { ...s.glint, active: s.glint.active && { ...s.glint.active } },
    commissions: { ...s.commissions, slots: s.commissions.slots.map((x) => ({ ...x })) },
    choices: [...s.choices],
    emplacements: {
      loadout: [...s.emplacements.loadout],
      unlocked: [...s.emplacements.unlocked],
    },
    colossus: { ...s.colossus },
    sockets: {
      gems: [...s.sockets.gems],
      open: [...s.sockets.open],
      rewarded: [...s.sockets.rewarded],
    },
    armory: { marks: { ...s.armory.marks } },
    realm: {
      ...s.realm,
      perks: [...s.realm.perks],
      sigils: [...s.realm.sigils],
      sigilsPaid: [...s.realm.sigilsPaid],
      visited: [...s.realm.visited],
      bossWins: [...s.realm.bossWins],
      seeds: s.realm.seeds.map((x) => ({ ...x })),
    },
    run: {
      ...s.run,
      packsOpened: { ...s.run.packsOpened },
      unlockedTiers: [...s.run.unlockedTiers],
      upgrades: { ...s.run.upgrades },
      bonusSlotUsed: { ...s.run.bonusSlotUsed },
      volley: { ...s.run.volley },
      lode: {
        ...s.run.lode,
        upcoming: [...s.run.lode.upcoming],
        boss: s.run.lode.boss && { ...s.run.lode.boss },
      },
      battery: { ...s.run.battery },
      rules: { ...s.run.rules },
    },
    settings: {
      ...s.settings,
      audio: { ...s.settings.audio },
      automation: { ...s.settings.automation },
    },
    stats: { ...s.stats },
  };
}

export function createStore(opts: StoreOptions): GameStore {
  assertValidContent(opts.content);
  const content = opts.content;
  const now = opts.now ?? (() => Date.now());
  const state = signal<GameState>(opts.initial ?? createInitialState({ now: now() }));
  const events = createEmitter();
  const gems = gemById(content);
  const packById = new Map(content.packs.map((p) => [p.id, p]));
  const forcedRarity = signal<Rarity | null>(null);

  // Store-local, not persisted: auto-opener accumulator and the last open for rerolls.
  let autoAcc = 0;
  /** Seconds since the last Auto-Refine check. */
  let autoRefineAcc = 0;
  let lastOpen: { result: OpenResult; roll: PackRoll } | null = null;
  /** Cards from the current apply batch that added a star. */
  const starred = new WeakSet<RevealedCard>();

  const mods = computed(() => computeMods(state.value, content));
  /** Context handed to system hooks (src/engine/systems). */
  const makeCtx = (m: Mods): SystemContext => ({
    content,
    events,
    now,
    mods: m,
    addDust: (s, amount) => addDust(s, amount),
    addShards: (s, amount) => addShards(s, amount),
    grantPacks: (s, packs) => {
      if (packs.length === 0) return;
      s.packQueue.push(...packs);
      events.emit('pack.granted', { packs });
    },
    withRng: (s, fn) => {
      const rng = createRng(s.rng);
      const out = fn(rng);
      s.rng = rng.state();
      return out;
    },
    income: (s) => incomePerSecond(s, content, computeMods(s, content)),
    buyMine: (s) => tryBuy(() => buyMineOn(s, m, true)),
    buyPacks: (s, tier, count) => tryBuy(() => buyPacksOn(s, m, tier, count, true)),
    applyGem: (s, id) => {
      const gem = gems.get(id);
      if (!gem) throw new ActionError('invalid', `unknown gem ${id}`);
      const setsBefore = completedSets(s, content);
      const card = applyGem(s, m, gem, false, incomePerSecond(s, content, m));
      settleSets(s, setsBefore);
      unlockTiers(s, computeMods(s, content));
      return card;
    },
    lodeBroken: (s, info) => {
      const ctx = makeCtx(m);
      for (const sys of SYSTEMS) sys.lodeBroken?.(s, info, ctx);
    },
  });

  /** Run a purchase for an automation perk: false instead of an ActionError. */
  const tryBuy = (fn: () => void): boolean => {
    try {
      fn();
      return true;
    } catch (e) {
      if (e instanceof ActionError) return false;
      throw e;
    }
  };

  /** Action dispatch hook: every system sees every state-changing action. */
  const dispatchAction = (s: GameState, m: Mods, a: ActionEvent) => {
    const ctx = makeCtx(m);
    for (const sys of SYSTEMS) sys.action?.(s, a, ctx);
  };

  /** Run `fn` on a draft and commit it. Throws from `fn` leave state untouched. */
  const edit = <T>(fn: (s: GameState, m: Mods) => T): T => {
    const s = draft(state.value);
    const out = fn(s, mods.peek());
    state.value = s;
    return out;
  };

  const requireFunds = (s: GameState, currency: keyof GameState['currencies'], amount: number) => {
    if (s.currencies[currency] < amount) {
      const short = formatNumber(Math.max(1, Math.ceil(amount - s.currencies[currency])));
      const name = currency.charAt(0).toUpperCase() + currency.slice(1);
      throw new ActionError('insufficient-funds', `Need ${short} more ${name}`);
    }
    s.currencies[currency] -= amount;
  };

  const addDust = (s: GameState, amount: number) => {
    s.currencies.dust += amount;
    s.stats.totalDustEarned += amount;
  };
  const addShards = (s: GameState, amount: number) => {
    s.currencies.shards += amount;
    s.stats.totalShardsEarned += amount;
    if (amount > 0) events.emit('hud.shards.count', { shards: s.currencies.shards });
  };

  const unlockTiers = (s: GameState, m: Mods) => {
    for (const tier of tiersMeetingUnlock(s, content, m)) {
      if (!s.run.unlockedTiers.includes(tier)) {
        s.run.unlockedTiers.push(tier);
        events.emit('tier.unlocked', { tier });
      }
    }
  };

  /** Apply one gem to the collection. Returns the revealed card. */
  const applyGem = (
    s: GameState,
    m: Mods,
    gem: GemDef,
    forced: boolean,
    income: number,
  ): RevealedCard => {
    const card: RevealedCard = {
      gemId: gem.id,
      isNew: false,
      starsAfter: 0,
      shards: 0,
      dust: 0,
      forced,
    };
    const entry = s.collection[gem.id];
    if (!entry) {
      s.collection[gem.id] = {
        stars: 0,
        overflow: 0,
        firstFound: now(),
        seen: false,
        radiant: false,
      };
      card.isNew = true;
    } else if (gem.rarity === 'common' && gem.family !== null && m.commonDupesToDust) {
      card.dust = GEODE_INCOME_SECONDS * income;
      card.starsAfter = entry.stars;
      const capped = entry.stars >= m.starCap;
      s.collection[gem.id] = capped
        ? { ...entry, overflow: entry.overflow + 1 }
        : { ...entry, stars: entry.stars + 1 };
      card.starsAfter = s.collection[gem.id]!.stars;
      if (!capped) starred.add(card);
    } else if (entry.stars < m.starCap) {
      s.collection[gem.id] = { ...entry, stars: entry.stars + 1 };
      card.starsAfter = entry.stars + 1;
      card.shards = shatterShards(gem, false, m);
      starred.add(card);
    } else {
      s.collection[gem.id] = { ...entry, overflow: entry.overflow + 1 };
      card.starsAfter = entry.stars;
      card.shards = shatterShards(gem, true, m);
    }
    card.step = cardStep(gem, entry, s.collection[gem.id]!, m.starCap);
    if (card.shards > 0) addShards(s, card.shards);
    if (card.dust > 0) addDust(s, card.dust);
    s.stats.bestRarityFound = Math.max(s.stats.bestRarityFound, RARITY_RANK[gem.rarity]);
    return card;
  };

  /** Sets newly completed between `before` and now; grants Keys for family completion. */
  const settleSets = (s: GameState, before: ReadonlySet<string>): string[] => {
    const after = completedSets(s, content);
    const done: string[] = [];
    for (const set of content.sets) {
      if (after.has(set.id) && !before.has(set.id)) {
        done.push(set.id);
        if (set.condition.kind === 'family') {
          s.currencies.keys += FAMILY_COMPLETE_KEYS;
          events.emit('key.dropped', { amount: FAMILY_COMPLETE_KEYS });
        }
        events.emit('set.complete', { setId: set.id });
      }
    }
    return done;
  };

  const openOne = (s: GameState, m: Mods, index = 0): OpenResult => {
    if (s.packQueue.length === 0) throw new ActionError('empty-queue', 'no packs queued');
    if (!Number.isInteger(index) || index < 0 || index >= s.packQueue.length)
      throw new ActionError('invalid', `no queued pack at ${index}`);
    const queued = s.packQueue.splice(index, 1)[0]!;
    const tier = queued.tier;
    const pack = packById.get(tier);
    if (!pack) throw new ActionError('invalid', `unknown pack ${tier}`);
    const rng = createRng(s.rng);
    const roll = rollPack(s, content, m, pack, rng, {
      forceRarity: forcedRarity.peek(),
      queued,
    });
    forcedRarity.value = null;
    s.rng = rng.state();

    const income = incomePerSecond(s, content, m);
    const setsBefore = completedSets(s, content);

    // Reveal events (pack.tear, card.flip, card.reveal.*, card.new, card.shatter) are emitted
    // by the opening UI, which owns reveal timing (WP3). The engine emits pack.opened only.
    const cards = roll.slots.map((slot) => applyGem(s, m, slot.gem, slot.forced, income));

    if (roll.bonusSlotFamily) s.run.bonusSlotUsed[roll.bonusSlotFamily] = true;
    if (pack.pity) s.pity[tier] = roll.pityHit ? 0 : s.pity[tier] + 1;
    s.run.packsOpened[tier] += 1;
    s.stats.totalPacksOpened += 1;
    if (queued.tier === 'elemental') s.stats.elementalPacksOpened += 1;
    if (queued.seal) s.stats.sealedPacksOpened += 1;
    if (roll.keysDropped > 0) {
      s.currencies.keys += roll.keysDropped;
      events.emit('key.dropped', { amount: roll.keysDropped });
    }

    const setsCompleted = settleSets(s, setsBefore);
    // Sets may have changed mods (relics, families): recompute for unlocks.
    unlockTiers(s, computeMods(s, content));

    const result: OpenResult = {
      tier,
      seal: queued.seal,
      source: queued.source,
      cards,
      newGems: cards.filter((c) => c.isNew).length,
      starsGained: cards.filter((c) => starred.has(c)).length,
      shards: cards.reduce((a, c) => a + c.shards, 0),
      keysDropped: roll.keysDropped,
      setsCompleted,
    };
    lastOpen = { result, roll };
    const ctx = makeCtx(m);
    for (const sys of SYSTEMS) sys.packOpened?.(s, result, ctx);
    events.emit('pack.opened', result);
    return result;
  };

  /** Advance time by dt seconds on a draft. */
  const advance = (s: GameState, m: Mods, dtS: number) => {
    if (dtS <= 0) return;
    // preTick hook: the Volley timer (systems/volley.ts), before income.
    const pre = makeCtx(m);
    for (const sys of SYSTEMS) sys.preTick?.(s, dtS, pre);
    const income = incomePerSecond(s, content, m);
    const gained = income * dtS;
    addDust(s, gained);
    s.run.elapsedS += dtS;
    s.stats.playTimeS += dtS;
    events.emit('hud.dust.tick', { dust: gained });

    // Tick hook: lodes, Glints, Frenzy.
    const ctx = makeCtx(m);
    for (const sys of SYSTEMS) sys.tick?.(s, dtS, ctx);

    // Auto-Opener.
    if (m.autoOpenerIntervalS !== null && s.packQueue.length > 0) {
      autoAcc += dtS;
      while (autoAcc >= m.autoOpenerIntervalS && s.packQueue.length > 0) {
        autoAcc -= m.autoOpenerIntervalS;
        openOne(s, m);
      }
    } else {
      autoAcc = 0;
    }
  };

  /** Buy one turret on a draft. Throws before changing anything when Dust is short. */
  const buyMineOn = (s: GameState, m: Mods, auto: boolean) => {
    requireFunds(s, 'dust', mineCost(s));
    const rank = seamsFor(s.run.mines);
    s.run.mines += 1;
    if (seamsFor(s.run.mines) > rank)
      events.emit('seam.struck', {
        rank: seamsFor(s.run.mines),
        turrets: s.run.mines + m.extraMines,
      });
    dispatchAction(s, m, auto ? { type: 'buyMine', auto } : { type: 'buyMine' });
  };

  /**
   * Buy packs on a draft. Throws before changing anything when locked or short.
   * Automation buys (auto) skip pack.bought; the automation system emits auto.pack.
   */
  const buyPacksOn = (s: GameState, m: Mods, tier: PackTier, count: number, auto: boolean) => {
    const pack = packById.get(tier);
    if (!pack) throw new ActionError('invalid', `unknown pack ${tier}`);
    if (!isTierUnlocked(s, tier)) throw new ActionError('locked', `${tier} is locked`);
    const bought = packsBoughtThisRun(s, tier);
    const ahead = packsAhead(s, tier);
    const total = packCost(pack, m, bought, count, ahead);
    requireFunds(s, pack.price.currency, total);
    const packs: QueuedPack[] = [];
    for (let i = 0; i < count; i++)
      packs.push({ tier, seal: null, family: null, source: 'bought' });
    s.packQueue.push(...packs);
    if (isSupplyTier(pack))
      s.run.packHeat = packSupplyDebt(s) + s.run.elapsedS / PACK_SUPPLY.refillS + count;
    // Fool's Coin: each Dust pack has a chance to be refunded.
    if (m.freePackChance > 0 && pack.price.currency === 'dust') {
      const rng = createRng(s.rng);
      for (let i = 0; i < count; i++)
        if (rng.next() < m.freePackChance)
          s.currencies.dust += packPrice(pack, m, bought + i, ahead + i);
      s.rng = rng.state();
    }
    dispatchAction(
      s,
      m,
      auto
        ? { type: 'buyPack', tier, count, packs, auto }
        : { type: 'buyPack', tier, count, packs },
    );
    if (!auto) events.emit('pack.bought', { tier, count });
  };

  /** Open up to `count` packs on a draft, then the bulkOpened hooks (Fusion Press). */
  const openBulkOn = (s: GameState, m: Mods, count: number): BulkOpen => {
    const results: OpenResult[] = [];
    const n = Math.min(count, s.packQueue.length);
    for (let i = 0; i < n; i++) {
      results.push(openOne(s, m));
      // Later packs in a bulk open see the mods the earlier ones produced.
      m = computeMods(s, content);
    }
    const bulk: BulkOpen = { results, fusions: [] };
    if (results.length > 0) {
      const ctx = makeCtx(m);
      for (const sys of SYSTEMS) sys.bulkOpened?.(s, bulk, ctx);
    }
    return bulk;
  };

  const freshRun = (s: GameState, m: Mods): RunState => {
    const unlocked: PackTier[] = ['rough'];
    if (s.refines >= 1) unlocked.push(TIER_UNLOCKED_AFTER_FIRST_REFINE);
    for (const t of m.startTiers) if (!unlocked.includes(t)) unlocked.push(t);
    return {
      elapsedS: 0,
      mines: 1,
      packsOpened: Object.fromEntries(PACK_TIERS.map((t) => [t, 0])) as Record<PackTier, number>,
      unlockedTiers: unlocked,
      upgrades: {},
      bonusSlotUsed: {},
      volley: freshVolley(),
      lode: freshLode(),
      battery: freshBattery(),
      rules: freshRules(),
    };
  };

  const derived: Derived = {
    incomePerSecond: computed(() => incomePerSecond(state.value, content, mods.value)),
    collectionScore: computed(() => collectionScore(state.value, content)),
    uniqueGems: computed(() => Object.keys(state.value.collection).length),
    luckPoints: computed(() => Math.min(1, mods.value.luckPoints / LUCK_POINT_CAP)),
    canRefine: computed(() => scoreAllowsRefine(collectionScore(state.value, content))),
    refinePreview: computed(() =>
      refinePrisms(state.value, collectionScore(state.value, content), mods.value, content),
    ),
    packPrice: computed(
      () =>
        Object.fromEntries(
          content.packs.map((p) => [
            p.id,
            packPrice(
              p,
              mods.value,
              packsBoughtThisRun(state.value, p.id),
              packsAhead(state.value, p.id),
            ),
          ]),
        ) as Record<PackTier, number>,
    ),
    nextPackTell: computed(() => {
      const s = state.value;
      const head = s.packQueue[0];
      const pack = head ? packById.get(head.tier) : undefined;
      if (!head || !pack) return null;
      // Preview with a copy of the RNG: the real open draws the same numbers.
      const roll = rollPack(s, content, mods.value, pack, createRng(s.rng), {
        forceRarity: forcedRarity.value,
        queued: head,
      });
      return bestRarity(roll.slots);
    }),
    turretFire: computed(() => turretFire(state.value, mods.value)),
    lode: computed(() => lodeView(state.value, content, mods.value)),
    nextGoals: computed(() => nextGoals(state.value, content, mods.value, derived.lode.value)),
    renown: computed(() => renown(state.value, content)),
    emplacements: computed(() => emplacementView(state.value, content, mods.value)),
    colossus: computed(() => colossusView(state.value, content, mods.value)),
    battery: computed(() => batteryView(state.value, content, mods.value)),
    armory: computed(() => armoryView(state.value, content)),
    realm: computed(() => realmView(state.value, content, mods.value)),
  };

  const actions: GameActions = {
    tick(dtS) {
      if (!(dtS > 0)) return;
      edit((s, m) => advance(s, m, dtS));
      // Auto-Refine (Essence perk): checked once a second, after the tick settled the collection.
      autoRefineAcc += dtS;
      if (autoRefineAcc >= AUTO_REFINE_CHECK_S) {
        autoRefineAcc = 0;
        if (autoRefineDue(state.value, content, mods.peek())) actions.refine();
      }
    },

    tap(opts) {
      edit((s, m) => {
        const dust = tapDust(s, content, m);
        addDust(s, dust);
        s.stats.totalTaps += 1;
        dispatchAction(s, m, { type: 'tap', weak: opts?.weak === true, dust });
      });
    },

    buyMine() {
      edit((s, m) => buyMineOn(s, m, false));
    },

    buyPack(tier, count = 1) {
      if (!Number.isInteger(count) || count < 1)
        throw new ActionError('invalid', 'count must be a positive integer');
      edit((s, m) => buyPacksOn(s, m, tier, count, false));
    },

    openPack(index = 0) {
      return edit((s, m) => openOne(s, m, index));
    },

    openPacks(count) {
      return edit((s, m) => openBulkOn(s, m, count)).results;
    },

    openBulk(count) {
      return edit((s, m) => openBulkOn(s, m, count));
    },

    rerollCard(cardIndex) {
      if (!lastOpen) throw new ActionError('not-available', 'nothing to reroll');
      const { result, roll } = lastOpen;
      const old = result.cards[cardIndex];
      const slot = roll.slots[cardIndex];
      const pack = packById.get(result.tier);
      if (!old || !slot || !pack) throw new ActionError('invalid', 'bad card index');
      if (slot.gem.family === null) throw new ActionError('invalid', 'relics cannot be rerolled');
      return edit((s, m) => {
        requireFunds(s, 'keys', REROLL_KEY_COST);
        // Revert the old card.
        const entry = s.collection[old.gemId];
        if (entry) {
          // A later card in the same pack may have starred this gem; it then becomes the first copy.
          if (old.isNew && entry.stars === 0) delete s.collection[old.gemId];
          else if (old.isNew) s.collection[old.gemId] = { ...entry, stars: entry.stars - 1 };
          else if (starred.has(old)) s.collection[old.gemId] = { ...entry, stars: entry.stars - 1 };
          else s.collection[old.gemId] = { ...entry, overflow: Math.max(0, entry.overflow - 1) };
        }
        s.currencies.shards = Math.max(0, s.currencies.shards - old.shards);
        s.currencies.dust = Math.max(0, s.currencies.dust - old.dust);
        // Roll a fresh gem of the same tier's weights.
        const rng = createRng(s.rng);
        const fresh = rollPack(s, content, m, { ...pack, gemsPerPack: 1, relicSlots: 0 }, rng);
        s.rng = rng.state();
        const gem = fresh.slots[0]!.gem;
        const card = applyGem(s, m, gem, false, incomePerSecond(s, content, m));
        const cards = result.cards.slice();
        cards[cardIndex] = card;
        const next: OpenResult = {
          ...result,
          cards,
          newGems: cards.filter((c) => c.isNew).length,
          starsGained: cards.filter((c) => starred.has(c)).length,
          shards: cards.reduce((a, c) => a + c.shards, 0),
        };
        const slots = roll.slots.slice();
        slots[cardIndex] = { gem, forced: false };
        lastOpen = { result: next, roll: { ...roll, slots } };
        dispatchAction(s, m, { type: 'rerollCard', index: cardIndex, result: next });
        return next;
      });
    },

    buyUpgrade(id) {
      edit((s, m) => {
        const def = content.upgrades.find((u) => u.id === id);
        if (!def) throw new ActionError('invalid', `unknown upgrade ${id}`);
        const level = upgradeLevel(s, id);
        if (level >= def.maxLevel) throw new ActionError('max-level', `${id} is maxed`);
        if (def.requires && upgradeLevel(s, def.requires) < 1)
          throw new ActionError('locked', `${id} requires ${def.requires}`);
        requireFunds(s, 'shards', upgradeCost(def.baseCost, def.costGrowth, level));
        s.run.upgrades[id] = level + 1;
        dispatchAction(s, m, { type: 'buyUpgrade', id, level: level + 1 });
        events.emit('upgrade.buy', { id, level: level + 1 });
      });
    },

    buyPrismPerk(id) {
      edit((s, m) => {
        const def = content.prismPerks.find((p) => p.id === id);
        if (!def) throw new ActionError('invalid', `unknown perk ${id}`);
        const level = perkLevel(s, id);
        if (level >= def.maxLevel) throw new ActionError('max-level', `${id} is maxed`);
        requireFunds(s, 'prisms', def.costPerLevel);
        s.prismPerks[id] = level + 1;
        dispatchAction(s, m, { type: 'buyPrismPerk', id, level: level + 1 });
        events.emit('upgrade.buy', { id, level: level + 1 });
      });
    },

    craftGem(id) {
      edit((s, m) => {
        if (!m.craftingUnlocked) throw new ActionError('locked', 'crafting bench not owned');
        const gem = gems.get(id);
        if (!gem) throw new ActionError('invalid', `unknown gem ${id}`);
        if (gem.family === null) throw new ActionError('invalid', 'relics cannot be crafted');
        requireFunds(s, 'shards', craftCost(gem, m));
        const setsBefore = completedSets(s, content);
        applyGem(s, m, gem, false, incomePerSecond(s, content, m));
        settleSets(s, setsBefore);
        unlockTiers(s, computeMods(s, content));
        dispatchAction(s, m, { type: 'craftGem', id });
      });
    },

    refine() {
      return edit((s, m) => {
        const score = collectionScore(s, content);
        if (!scoreAllowsRefine(score))
          throw new ActionError('not-available', 'collection score below threshold');
        events.emit('refine.start', {});
        // Best run (sizes the Colossus): Dust earned since this run started.
        const runDust = s.stats.totalDustEarned - s.colossus.runDustStart;
        s.records.bestRunDust = Math.max(s.records.bestRunDust, runDust);
        s.colossus.runDustStart = s.stats.totalDustEarned;
        const prisms = refinePrisms(s, score, m, content);
        s.prismsEarnedFromScore += prisms;
        s.currencies.prisms += prisms;
        s.currencies.keys += m.refineKeys;
        s.currencies.dust = 0;
        s.currencies.shards = 0;
        s.refines += 1;
        s.run = freshRun(s, m);
        // Packs bought with Dust are lost; Key-bought packs stay queued.
        s.packQueue = s.packQueue.filter((q) => packById.get(q.tier)?.price.currency === 'keys');
        addDust(s, m.headStart.dust);
        for (let i = 0; i < m.headStart.roughPacks; i++)
          s.packQueue.unshift({ tier: 'rough', seal: null, family: null, source: 'headStart' });
        autoAcc = 0;
        lastOpen = null;
        unlockTiers(s, computeMods(s, content));
        const ctx = makeCtx(m);
        for (const sys of SYSTEMS) sys.refine?.(s, ctx);
        const result: RefineResult = { prisms, keys: m.refineKeys, scoreBefore: score };
        events.emit('refine.done', result);
        return result;
      });
    },

    collectOffline(nowMs) {
      return edit((s, m) => {
        const awayS = Math.max(0, (nowMs - s.lastSeen) / 1000);
        const elapsedS = Math.min(awayS, m.offlineCapS);
        const dust = elapsedS * s.incomeAtSave * m.offlineRate;
        addDust(s, dust);
        const opened: OpenResult[] = [];
        if (m.offlineAutoOpenerIntervalS !== null) {
          const n = Math.min(
            Math.floor(elapsedS / m.offlineAutoOpenerIntervalS),
            s.packQueue.length,
          );
          let mm = m;
          for (let i = 0; i < n; i++) {
            opened.push(openOne(s, mm));
            mm = computeMods(s, content);
          }
        }
        s.lastSeen = nowMs;
        const result: OfflineResult = {
          elapsedS,
          awayS,
          dust,
          opened,
          haul: [],
          lodesBroken: 0,
          colossusDamage: 0,
        };
        dispatchAction(s, m, { type: 'collectOffline', elapsedS, awayS, result });
        return result;
      });
    },

    challengeBoss() {
      edit((s, m) => challengeBoss(s, makeCtx(m)));
    },

    catchGlint() {
      edit((s, m) => catchGlint(s, makeCtx(m)));
    },

    claimTrophy(id) {
      edit((s, m) => claimTrophy(s, id, makeCtx(m)));
    },

    claimMilestone(step) {
      edit((s, m) => claimMilestone(s, step, makeCtx(m)));
    },

    rollCommissions(dayKey) {
      edit((s, m) => rollCommissions(s, dayKey, makeCtx(m)));
    },

    claimCommission(slot) {
      edit((s, m) => claimCommission(s, slot, makeCtx(m)));
    },

    claimCommissionCrate() {
      edit((s, m) => claimCommissionCrate(s, makeCtx(m)));
    },

    chooseGem(offer, pick) {
      edit((s, m) => chooseGem(s, offer, pick, makeCtx(m)));
    },

    setWishlist(id) {
      if (id !== null) {
        const gem = gems.get(id);
        if (!gem) throw new ActionError('invalid', `unknown gem ${id}`);
        if (gem.family === null) throw new ActionError('invalid', 'relics cannot be crafted');
      }
      if (state.value.wishlist === id) return;
      edit((s) => {
        s.wishlist = id;
      });
    },

    makeRadiant(id) {
      edit((s, m) => makeRadiant(s, id, makeCtx(m)));
    },

    setHardpoint(slot, type) {
      edit((s, m) => setHardpoint(s, slot, type, makeCtx(m)));
    },

    unlockEmplacement(id) {
      edit((s, m) => unlockEmplacement(s, id, makeCtx(m)));
    },

    fireUlt(slot) {
      edit((s, m) => {
        const emplacement = fireUlt(s, slot, makeCtx(m));
        dispatchAction(s, m, { type: 'fireUlt', slot, emplacement });
      });
    },

    setSocket(slot, gemId) {
      edit((s, m) => setSocket(s, slot, gemId, makeCtx(m)));
    },

    buyMark(type) {
      edit((s, m) => buyMark(s, type, makeCtx(m)));
    },

    fireVolley() {
      edit((s, m) => fireVolley(s, makeCtx(m)));
    },

    attune(realm) {
      if (!(REALMS as readonly string[]).includes(realm))
        throw new ActionError('invalid', `unknown realm ${String(realm)}`);
      return edit((s, m) => {
        // E2 decides whether it is allowed and what it grants; the reset is generic.
        const plan = planAttune(s, realm, makeCtx(m));
        const from = s.realm.current;
        events.emit('attune.start', { realm, from });
        const runDust = s.stats.totalDustEarned - s.colossus.runDustStart;
        s.records.bestRunDust = Math.max(s.records.bestRunDust, runDust);
        s.colossus.runDustStart = s.stats.totalDustEarned;
        const prismsReset = s.currencies.prisms;
        s.currencies.dust = 0;
        s.currencies.shards = 0;
        s.currencies.prisms = 0;
        s.prismPerks = { ...plan.keepPrismPerks };
        const firstVisit = !s.realm.visited.includes(realm);
        s.realm = {
          ...s.realm,
          current: realm,
          attunes: s.realm.attunes + 1,
          essence: s.realm.essence + plan.essence,
          essenceEarned: s.realm.essenceEarned + plan.essence,
          visited: firstVisit ? [...s.realm.visited, realm] : s.realm.visited,
          cycleScoreBase: realmScore(s, content, realm),
          cyclePrisms: 0,
          cycleRefines: 0,
          seeds: [],
        };
        const m2 = computeMods(s, content);
        s.run = freshRun(s, m2);
        s.packQueue = s.packQueue.filter((q) => packById.get(q.tier)?.price.currency === 'keys');
        autoAcc = 0;
        lastOpen = null;
        unlockTiers(s, m2);
        const result: AttuneResult = {
          realm,
          from,
          essence: plan.essence,
          prismsReset,
          packs: [],
          firstVisit,
        };
        const ctx = makeCtx(m2);
        for (const sys of SYSTEMS) sys.attune?.(s, result, ctx);
        events.emit('attune.done', result);
        return result;
      });
    },

    buyEssencePerk(id) {
      edit((s, m) => buyEssencePerk(s, id, makeCtx(m)));
    },

    collectSeeds() {
      edit((s, m) => collectSeeds(s, makeCtx(m)));
    },

    markSeen(id) {
      const entry = state.value.collection[id];
      if (!entry || entry.seen) return;
      edit((s) => {
        s.collection[id] = { ...entry, seen: true };
      });
    },

    updateSettings(patch) {
      edit((s) => {
        s.settings = { ...s.settings, ...patch };
      });
    },

    replaceState(next) {
      autoAcc = 0;
      lastOpen = null;
      forcedRarity.value = null;
      state.value = next;
    },

    debug: {
      grant(currency, amount) {
        edit((s) => {
          s.currencies[currency] += amount;
        });
      },
      forceRarity(rarity) {
        if (rarity !== null && !RARITIES.includes(rarity))
          throw new ActionError('invalid', `unknown rarity ${String(rarity)}`);
        forcedRarity.value = rarity;
      },
      grantPacks(packs) {
        for (const p of packs)
          if (!packById.has(p.tier)) throw new ActionError('invalid', `unknown pack ${p.tier}`);
        edit((s, m) =>
          makeCtx(m).grantPacks(
            s,
            packs.map((p) => ({ ...p })),
          ),
        );
      },
      warp(seconds) {
        if (!(seconds > 0)) return;
        edit((s, m) => {
          // One-second steps so Volleys and the auto-opener behave as in real time.
          let left = seconds;
          while (left > 0) {
            const dt = Math.min(1, left);
            advance(s, m, dt);
            left -= dt;
          }
        });
      },
    },
  };

  return { state, derived, actions, events, content };
}
