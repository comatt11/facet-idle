/**
 * Structural validation of a raw (already migrated) save object.
 * Content-independent: unknown gem or upgrade ids are tolerated here so that a
 * save made against a newer catalog still loads; the engine ignores unknown ids.
 */
import {
  BOOSTER_EFFECT_IDS,
  BOOSTER_RARITIES,
  CURRENCIES,
  EMPLACEMENT_TYPES,
  FAMILIES,
  FOCUS_SOCKET_COUNT,
  HARDPOINT_COUNT,
  LODE_TRAITS,
  MARK_MAX,
  PACK_TIERS,
  REALMS,
  SEALS,
} from '@facet/content';
import { CHOICE_SOURCES, GLINT_PRIZES, PACK_SOURCES, SCHEMA_VERSION } from '@facet/engine';

type Raw = Record<string, unknown>;

const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isStr = (v: unknown): v is string => typeof v === 'string';

export function validateState(raw: unknown): string[] {
  const errors: string[] = [];
  const err = (path: string, what: string) => errors.push(`${path}: ${what}`);
  if (!isObj(raw)) return ['root: not an object'];

  const num = (o: Raw, path: string, key: string, opts: { min?: number } = {}) => {
    const p = path === '' ? key : `${path}.${key}`;
    const v = o[key];
    if (!isNum(v)) return err(p, 'expected finite number');
    if (opts.min !== undefined && v < opts.min) err(p, `expected >= ${opts.min}`);
  };
  const bool = (o: Raw, path: string, key: string) => {
    if (!isBool(o[key])) err(`${path}.${key}`, 'expected boolean');
  };
  const numMap = (v: unknown, path: string, keys?: readonly string[], min = 0) => {
    if (!isObj(v)) return err(path, 'expected object');
    for (const [k, x] of Object.entries(v)) {
      if (!isNum(x) || x < min) err(`${path}.${k}`, `expected number >= ${min}`);
    }
    for (const k of keys ?? []) if (!(k in v)) err(`${path}.${k}`, 'missing');
  };
  const strArray = (v: unknown, path: string, allowed?: readonly string[]) => {
    if (!Array.isArray(v)) return err(path, 'expected array');
    v.forEach((x, i) => {
      if (!isStr(x)) err(`${path}[${i}]`, 'expected string');
      else if (allowed && !allowed.includes(x)) err(`${path}[${i}]`, `unknown value "${x}"`);
    });
  };

  if (raw.schemaVersion !== SCHEMA_VERSION)
    err('schemaVersion', `expected ${SCHEMA_VERSION}, got ${String(raw.schemaVersion)}`);
  num(raw, '', 'createdAt', { min: 0 });
  num(raw, '', 'lastSeen', { min: 0 });
  num(raw, '', 'incomeAtSave', { min: 0 });

  const rng = raw.rng;
  if (!isObj(rng)) err('rng', 'expected object');
  else {
    const s = rng.s;
    if (!Array.isArray(s) || s.length !== 4 || !s.every(isNum)) err('rng.s', 'expected 4 numbers');
    num(rng, 'rng', 'counter', { min: 0 });
  }

  const oneOf = (
    o: Raw,
    path: string,
    key: string,
    allowed: readonly string[],
    nullable = false,
  ) => {
    const v = o[key];
    if (nullable && v === null) return;
    if (!isStr(v) || !allowed.includes(v))
      err(`${path}.${key}`, `expected one of ${allowed.join('|')}${nullable ? '|null' : ''}`);
  };
  const numArray = (v: unknown, path: string) => {
    if (!Array.isArray(v)) return err(path, 'expected array');
    v.forEach((x, i) => {
      if (!isNum(x)) err(`${path}[${i}]`, 'expected finite number');
    });
  };

  numMap(raw.currencies, 'currencies', CURRENCIES);
  if (!Array.isArray(raw.packQueue)) err('packQueue', 'expected array');
  else
    raw.packQueue.forEach((q: unknown, i) => {
      const p = `packQueue[${i}]`;
      if (!isObj(q)) return err(p, 'expected object');
      oneOf(q, p, 'tier', PACK_TIERS);
      oneOf(q, p, 'seal', SEALS, true);
      oneOf(q, p, 'family', FAMILIES, true);
      oneOf(q, p, 'source', PACK_SOURCES);
    });

  const collection = raw.collection;
  if (!isObj(collection)) err('collection', 'expected object');
  else {
    for (const [id, entry] of Object.entries(collection)) {
      const p = `collection.${id}`;
      if (!isObj(entry)) {
        err(p, 'expected object');
        continue;
      }
      num(entry, p, 'stars', { min: 0 });
      num(entry, p, 'overflow', { min: 0 });
      num(entry, p, 'firstFound', { min: 0 });
      bool(entry, p, 'seen');
      bool(entry, p, 'radiant');
    }
  }

  numMap(raw.pity, 'pity', PACK_TIERS);
  numMap(raw.prismPerks, 'prismPerks');
  num(raw, '', 'prismsEarnedFromScore', { min: 0 });
  num(raw, '', 'refines', { min: 0 });
  strArray(raw.achievements, 'achievements');
  strArray(raw.trophiesClaimed, 'trophiesClaimed');
  numArray(raw.milestonesClaimed, 'milestonesClaimed');

  const records = raw.records;
  if (!isObj(records)) err('records', 'expected object');
  else {
    num(records, 'records', 'bestDepth', { min: 0 });
    numArray(records.bossDepths, 'records.bossDepths');
    num(records, 'records', 'bestRunDust', { min: 0 });
  }

  const emp = raw.emplacements;
  if (!isObj(emp)) err('emplacements', 'expected object');
  else {
    const lo = emp.loadout;
    // 6 hardpoints, 7 with the Seventh Hardpoint Essence perk.
    if (!Array.isArray(lo) || lo.length < HARDPOINT_COUNT || lo.length > HARDPOINT_COUNT + 1)
      err('emplacements.loadout', `expected ${HARDPOINT_COUNT} or ${HARDPOINT_COUNT + 1} entries`);
    else
      lo.forEach((x: unknown, i) => {
        if (x !== null && (!isStr(x) || !(EMPLACEMENT_TYPES as readonly string[]).includes(x)))
          err(`emplacements.loadout[${i}]`, 'expected an emplacement type or null');
      });
    strArray(emp.unlocked, 'emplacements.unlocked', EMPLACEMENT_TYPES);
  }

  const sockets = raw.sockets;
  if (!isObj(sockets)) err('sockets', 'expected object');
  else {
    const g = sockets.gems;
    if (!Array.isArray(g) || g.length !== FOCUS_SOCKET_COUNT)
      err('sockets.gems', `expected ${FOCUS_SOCKET_COUNT} entries`);
    else
      g.forEach((x: unknown, i) => {
        if (x !== null && !isStr(x)) err(`sockets.gems[${i}]`, 'expected string or null');
      });
    const o = sockets.open;
    if (!Array.isArray(o) || o.length !== FOCUS_SOCKET_COUNT || !o.every(isBool))
      err('sockets.open', `expected ${FOCUS_SOCKET_COUNT} booleans`);
    strArray(sockets.rewarded, 'sockets.rewarded', FAMILIES);
  }

  const armory = raw.armory;
  if (!isObj(armory)) err('armory', 'expected object');
  else {
    const marks = armory.marks;
    if (!isObj(marks)) err('armory.marks', 'expected object');
    else
      for (const t of EMPLACEMENT_TYPES) {
        const m = marks[t];
        if (!isNum(m) || !Number.isInteger(m) || m < 1 || m > MARK_MAX)
          err(`armory.marks.${t}`, `expected an integer 1..${MARK_MAX}`);
      }
  }

  const realm = raw.realm;
  if (!isObj(realm)) err('realm', 'expected object');
  else {
    if (
      realm.current !== null &&
      !(isStr(realm.current) && (REALMS as readonly string[]).includes(realm.current))
    )
      err('realm.current', 'expected a realm or null');
    for (const k of [
      'attunes',
      'essence',
      'essenceEarned',
      'cycleScoreBase',
      'cyclePrisms',
      'cycleRefines',
    ])
      num(realm, 'realm', k, { min: 0 });
    bool(realm, 'realm', 'unlocked');
    strArray(realm.perks, 'realm.perks');
    strArray(realm.sigils, 'realm.sigils', REALMS);
    strArray(realm.sigilsPaid, 'realm.sigilsPaid', REALMS);
    strArray(realm.visited, 'realm.visited', REALMS);
    strArray(realm.bossWins, 'realm.bossWins', REALMS);
    if (!Array.isArray(realm.seeds)) err('realm.seeds', 'expected array');
    else
      realm.seeds.forEach((x: unknown, i) => {
        if (!isObj(x)) return err(`realm.seeds[${i}]`, 'expected object');
        num(x, `realm.seeds[${i}]`, 'ripensInS', { min: 0 });
      });
  }

  const bst = raw.boosters;
  if (!isObj(bst)) err('boosters', 'expected object');
  else {
    for (const k of ['dropFragments', 'sinceLegendary', 'colossiPaid', 'bossDepthPaid'])
      num(bst, 'boosters', k, { min: 0 });
    const booster = (x: unknown, path: string) => {
      if (!isObj(x)) return err(path, 'expected object');
      oneOf(x, path, 'effect', BOOSTER_EFFECT_IDS);
      oneOf(x, path, 'rarity', BOOSTER_RARITIES);
    };
    if (!Array.isArray(bst.owned)) err('boosters.owned', 'expected array');
    else bst.owned.forEach((x: unknown, i) => booster(x, `boosters.owned[${i}]`));
    const o = bst.offer;
    if (o !== null) {
      if (!isObj(o)) err('boosters.offer', 'expected object or null');
      else {
        oneOf(o, 'boosters.offer', 'rarity', BOOSTER_RARITIES);
        strArray(o.effects, 'boosters.offer.effects', BOOSTER_EFFECT_IDS);
      }
    }
  }

  const col = raw.colossus;
  if (!isObj(col)) err('colossus', 'expected object');
  else {
    for (const k of ['count', 'hp', 'maxHp', 'runDustStart']) num(col, 'colossus', k, { min: 0 });
    oneOf(col, 'colossus', 'family', FAMILIES, true);
    if (col.nextAt !== null && !(isNum(col.nextAt) && col.nextAt >= 0))
      err('colossus.nextAt', 'expected number >= 0 or null');
  }

  const glint = raw.glint;
  if (!isObj(glint)) err('glint', 'expected object');
  else {
    num(glint, 'glint', 'nextInS', { min: 0 });
    num(glint, 'glint', 'streak', { min: 0 });
    num(glint, 'glint', 'frenzyLeftS', { min: 0 });
    const a = glint.active;
    if (a !== null) {
      if (!isObj(a)) err('glint.active', 'expected object or null');
      else {
        num(a, 'glint.active', 'leftS', { min: 0 });
        oneOf(a, 'glint.active', 'prize', GLINT_PRIZES);
      }
    }
  }

  const com = raw.commissions;
  if (!isObj(com)) err('commissions', 'expected object');
  else {
    if (com.dayKey !== null && !isStr(com.dayKey))
      err('commissions.dayKey', 'expected string or null');
    bool(com, 'commissions', 'crateClaimed');
    num(com, 'commissions', 'daysPlayed', { min: 0 });
    if (!Array.isArray(com.slots)) err('commissions.slots', 'expected array');
    else
      com.slots.forEach((x: unknown, i) => {
        const p = `commissions.slots[${i}]`;
        if (!isObj(x)) return err(p, 'expected object');
        if (!isStr(x.id)) err(`${p}.id`, 'expected string');
        num(x, p, 'progress', { min: 0 });
        bool(x, p, 'claimed');
      });
  }

  if (!Array.isArray(raw.choices)) err('choices', 'expected array');
  else
    raw.choices.forEach((c: unknown, i) => {
      const p = `choices[${i}]`;
      if (!isObj(c)) return err(p, 'expected object');
      strArray(c.gems, `${p}.gems`);
      oneOf(c, p, 'source', CHOICE_SOURCES);
    });

  if (raw.wishlist !== null && !isStr(raw.wishlist)) err('wishlist', 'expected string or null');

  const run = raw.run;
  if (!isObj(run)) err('run', 'expected object');
  else {
    num(run, 'run', 'elapsedS', { min: 0 });
    num(run, 'run', 'mines', { min: 0 });
    numMap(run.packsOpened, 'run.packsOpened', PACK_TIERS);
    strArray(run.unlockedTiers, 'run.unlockedTiers', PACK_TIERS);
    numMap(run.upgrades, 'run.upgrades');
    const bsu = run.bonusSlotUsed;
    if (!isObj(bsu)) err('run.bonusSlotUsed', 'expected object');
    else
      for (const [k, v] of Object.entries(bsu))
        if (!isBool(v)) err(`run.bonusSlotUsed.${k}`, 'expected boolean');
    const volley = run.volley;
    if (!isObj(volley)) err('run.volley', 'expected object');
    else {
      num(volley, 'run.volley', 'nextInS', { min: 0 });
      num(volley, 'run.volley', 'activeForS', { min: 0 });
      num(volley, 'run.volley', 'charges', { min: 0 });
    }
    const lode = run.lode;
    if (!isObj(lode)) err('run.lode', 'expected object');
    else {
      num(lode, 'run.lode', 'depth', { min: 1 });
      num(lode, 'run.lode', 'hp', { min: 0 });
      num(lode, 'run.lode', 'maxHp', { min: 0 });
      num(lode, 'run.lode', 'bossesCleared', { min: 0 });
      oneOf(lode, 'run.lode', 'trait', LODE_TRAITS);
      strArray(lode.upcoming, 'run.lode.upcoming', LODE_TRAITS);
      if (lode.skin !== null && !isStr(lode.skin)) err('run.lode.skin', 'expected string or null');
      bool(lode, 'run.lode', 'farming');
      const boss = lode.boss;
      if (boss !== null) {
        if (!isObj(boss)) err('run.lode.boss', 'expected object or null');
        else
          for (const k of ['timeLeftS', 'durationS', 'weakPointInS', 'weakPointLeftS'])
            num(boss, 'run.lode.boss', k, { min: 0 });
      }
    }
    const bat = run.battery;
    if (!isObj(bat)) err('run.battery', 'expected object');
    else {
      for (const k of ['gatlingSpinS', 'railgunInS', 'openSeen'])
        num(bat, 'run.battery', k, { min: 0 });
      if (
        !Array.isArray(bat.ultCharge) ||
        !bat.ultCharge.every((x) => isNum(x) && x >= 0 && x <= 1)
      )
        err('run.battery.ultCharge', 'expected numbers 0..1');
      if (
        !Array.isArray(bat.ultTypes) ||
        !bat.ultTypes.every(
          (x) => x === null || (isStr(x) && (EMPLACEMENT_TYPES as readonly string[]).includes(x)),
        )
      )
        err('run.battery.ultTypes', 'expected emplacement types or null');
      if (!isObj(bat.ultLeftS)) err('run.battery.ultLeftS', 'expected object');
      else
        for (const [k, v] of Object.entries(bat.ultLeftS))
          if (!(EMPLACEMENT_TYPES as readonly string[]).includes(k) || !isNum(v) || v < 0)
            err(`run.battery.ultLeftS.${k}`, 'expected seconds for an emplacement type');
    }
    const rules = run.rules;
    if (!isObj(rules)) err('run.rules', 'expected object');
    else for (const k of ['burnStacks', 'burnDps', 'carry']) num(rules, 'run.rules', k, { min: 0 });
  }

  const settings = raw.settings;
  if (!isObj(settings)) err('settings', 'expected object');
  else {
    const audio = settings.audio;
    if (!isObj(audio)) err('settings.audio', 'expected object');
    else {
      bool(audio, 'settings.audio', 'muted');
      num(audio, 'settings.audio', 'music', { min: 0 });
      num(audio, 'settings.audio', 'effects', { min: 0 });
    }
    if (settings.reducedMotion !== null && !isBool(settings.reducedMotion))
      err('settings.reducedMotion', 'expected boolean or null');
    bool(settings, 'settings', 'haptics');
    const auto = settings.automation;
    if (!isObj(auto)) err('settings.automation', 'expected object');
    else {
      for (const k of ['foreman', 'quartermaster', 'autoChallenge', 'volley', 'autoRefine'])
        bool(auto, 'settings.automation', k);
      num(auto, 'settings.automation', 'autoRefineAt', { min: 0 });
    }
  }

  const stats = raw.stats;
  if (!isObj(stats)) err('stats', 'expected object');
  else {
    for (const k of [
      'totalDustEarned',
      'totalPacksOpened',
      'totalTaps',
      'totalShardsEarned',
      'playTimeS',
      'bestRarityFound',
      'lodesBroken',
      'bossesBeaten',
      'glintsCaught',
      'sealedPacksOpened',
      'fusions',
      'colossiDefeated',
      'autoTurrets',
      'autoPacks',
      'volleysFired',
      'marksBought',
      'realmLodesBroken',
      'elementalPacksOpened',
      'seedsCollected',
    ])
      num(stats, 'stats', k, { min: 0 });
  }

  return errors;
}
