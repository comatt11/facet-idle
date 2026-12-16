# Facet

A mobile-first, portrait idle game about opening gem packs. Mines produce Dust, Dust buys packs,
opened gems fill a permanent collection that multiplies income, and a Refine prestige converts
collection score into Prisms. Gems and crystals only. No real-money mechanics; Keys are earned,
never bought.

- Design doc (source of truth): https://claude.ai/artifact/HLJmXBkBFzhUrLq5GzVqHY
- Offline copy of the doc as of scaffold time: [docs/design.md](docs/design.md)
- Live build: https://comatt11.github.io/facet-idle/ (deploys from `main`)

## Stack

TypeScript, Vite, Preact + signals, plain CSS, one canvas for particles, localStorage saves,
PWA (installable, offline), GitHub Pages. No backend.

Target platform: mid-range phones in portrait. 390x844 is the reference viewport. Touch targets
44 px minimum, safe-area insets respected, bundle budget 200 KB gzip JS (`npm run size`).

## Commands

```
npm run dev          # Vite dev server on the LAN (open on a phone)
npm run check        # typecheck + lint + unit tests + build + size budget (what CI runs)
npm run test         # Vitest
npm run test:e2e     # Playwright suite (CHROME_PATH=/path/to/chrome to use a local browser)
npm run test:e2e:perf # frame-budget specs (titles tagged @perf), one at a time; see e2e/frame-budget.ts
npm run balance      # score the economy against the design pacing table (3 seeds, 26 h)
npm run balance -- --seeds 10 --hours 3   # first-hour guardrails (3 seeds are noise there)
npm run balance -- --no-turret            # the player without Sockets, Marks and boss Volleys
npm run balance -- --realms               # Elemental Realms pacing rows (60 h; --slot, --boss-elemental, --elemental-growth, --realm-hp)
npm run build        # BASE_PATH=/facet-idle/ for the Pages build
```

Open `/?debug` for the debug panel (time warp, grant currency, force rarity).

## Packages and import boundaries

`src/` holds four packages. The allowed dependency direction is enforced by ESLint
(`import-x/no-restricted-paths` in [eslint.config.js](eslint.config.js)); a PR that violates it fails CI.

| Package           | Owns                                                                       | May import                   |
| ----------------- | -------------------------------------------------------------------------- | ---------------------------- |
| `src/content`     | Gem catalog, pack tables, upgrades, perks, sets, relic effects, schema     | nothing                      |
| `src/engine`      | GameState, actions, RNG, events, derived signals, headless simulator       | content                      |
| `src/persistence` | serialize/deserialize, migrations, storage adapter, export/import, offline | engine, content              |
| `src/ui`          | Preact app, screens, pack-opening state machine, HUD, particles, audio     | engine, persistence, content |

Import packages by alias: `@facet/content`, `@facet/engine`, `@facet/persistence`.
`engine` and `content` are pure: no DOM, no timers, no storage (lint-enforced).

## The contract (what every WP builds against)

| File                                                 | Contains                                                                                                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [src/content/types.ts](src/content/types.ts)         | `Rarity`, `Family`, `PackTier`, `Cut`, `Currency`, `GemDef`, `PackTierDef`, `UpgradeNodeDef`, `PrismPerkDef`, `SetBonusDef`, `Content`, tuning constants |
| [src/content/validate.ts](src/content/validate.ts)   | `validateContent` / `assertValidContent`                                                                                                                 |
| [src/content/index.ts](src/content/index.ts)         | `CONTENT` (empty placeholder until WP1)                                                                                                                  |
| [src/engine/types.ts](src/engine/types.ts)           | `GameState`, `RunState`, `CollectionEntry`, `OpenResult`, `RevealedCard`, `OfflineResult`, `RefineResult`, `SCHEMA_VERSION`                              |
| [src/engine/actions.ts](src/engine/actions.ts)       | `GameActions`: every state-changing call the UI may make                                                                                                 |
| [src/engine/store.ts](src/engine/store.ts)           | `GameStore` = `{ state, derived, actions, events, content }`, `createStore`                                                                              |
| [src/engine/events.ts](src/engine/events.ts)         | `GameEvents`, `EVENT_NAMES` (sound hooks), `createEmitter`                                                                                               |
| [src/engine/rng.ts](src/engine/rng.ts)               | xoshiro128\*\* `createRng`, `seedState` (implemented)                                                                                                    |
| [src/engine/state.ts](src/engine/state.ts)           | `createInitialState` (implemented)                                                                                                                       |
| [src/engine/simulator.ts](src/engine/simulator.ts)   | `simulate`, `SimPolicy`, `SimReport`                                                                                                                     |
| [src/engine/format.ts](src/engine/format.ts)         | `formatNumber`, `formatDuration` (implemented)                                                                                                           |
| [src/persistence/index.ts](src/persistence/index.ts) | `StorageAdapter`, `SaveManager`, `LoadResult`, `Migration`, `computeOffline`                                                                             |
| [src/ui/screens.ts](src/ui/screens.ts)               | Screen ids for the bottom nav                                                                                                                            |
| [src/ui/store-context.tsx](src/ui/store-context.tsx) | `useStore()`                                                                                                                                             |
| [src/ui/styles/tokens.css](src/ui/styles/tokens.css) | CSS custom properties for rarity, tier, layout                                                                                                           |

### Phase 1 contract (schema 2, X0)

| File                                                                       | Contains                                                                                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [src/content/types.ts](src/content/types.ts)                               | `LodeTraitDef`, `SealDef`, `CommissionDef`, `TROPHY_TRACKS`; `AchievementDef.track/tier/goal`; `UpgradeEffect` `sealChance`                                 |
| [src/content/lodes.ts](src/content/lodes.ts), `seals.ts`, `commissions.ts` | Starting data (plan numbers). Owned by X1, X4, X7                                                                                                           |
| [src/engine/types.ts](src/engine/types.ts)                                 | `QueuedPack`, `LodeState`, `BossFight`, `Records`, `GlintState`, `CommissionsState`, `ChoiceOffer`, `LodeView`, `Goal`, new `Stats` counters                |
| [src/engine/actions.ts](src/engine/actions.ts)                             | `openPack(index?)`, `tap({ weak })`, `challengeBoss`, `catchGlint`, `claimTrophy`, `claimMilestone`, commissions, `chooseGem`, `setWishlist`, `makeRadiant` |
| [src/engine/events.ts](src/engine/events.ts)                               | `lode.*`, `boss.*`, `pack.granted`, `glint.*`, `frenzy.*`, `seal.crack`, `choice.*`, `trophy.*`, `commission.done`, `crate.ready`, `gem.*`                  |
| [src/engine/store.ts](src/engine/store.ts)                                 | `Derived.lode`, `Derived.nextGoals`, `Derived.renown`; hook calls (tick, pack opened, refine, action dispatch)                                              |
| [src/engine/systems/types.ts](src/engine/systems/types.ts)                 | `EngineSystem` hooks, `SystemContext`, `ActionEvent`                                                                                                        |
| [src/engine/systems/index.ts](src/engine/systems/index.ts)                 | `SYSTEMS` registry. One stub file per system: `lode`, `seals`, `choice`, `glint`, `trophies`, `radiant`, `commissions`, `goals`                             |
| [src/engine/mods.ts](src/engine/mods.ts)                                   | `computeMods` = base modifiers + every system's `mods` hook (Renown, Frenzy)                                                                                |
| [src/engine/phase1-fixtures.ts](src/engine/phase1-fixtures.ts)             | `phase1FixtureState`, `fixtureLode`, `fixtureGlint`, `fixtureSealedQueue`, `fixtureCommissions`, `fixtureChoice` for UI labs                                |
| [src/persistence/migrations.ts](src/persistence/migrations.ts)             | Migration 1 to 2 (queue strings to `QueuedPack`, defaults). Real v1 save in `src/persistence/fixtures/save-v1.json`                                         |

A system thread edits its own file under `src/engine/systems/` and never `store.ts`. Stub actions
throw `NotImplementedError` naming the owning package.

### Phase 2 contract (schema 3, Y0)

| File                                                                      | Contains                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [src/content/types.ts](src/content/types.ts)                              | `EMPLACEMENT_TYPES`, `HARDPOINT_COUNT`, `HARDPOINT_OPEN_AT`, `EMPLACEMENT_COPY_STRENGTH`, `EmplacementDef`; perk effects `foreman`, `quartermaster`, `autoChallenge`, `deepStart`; upgrade effect `fusion`; `Content.emplacements`  |
| [src/content/emplacements.ts](src/content/emplacements.ts), `colossus.ts` | Starting data at plan numbers. Owned by Y1, Y5                                                                                                                                                                                      |
| [src/engine/types.ts](src/engine/types.ts)                                | `EmplacementsState`, `BatteryState` (`run.battery`), `ColossusState`, `Records.bestRunDust`, `Settings.automation`, 4 `Stats` counters, `OfflineResult.colossusDamage`, `FusionLink`, `BulkOpen`, `EmplacementView`, `ColossusView` |
| [src/engine/actions.ts](src/engine/actions.ts)                            | `openBulk(count)`, `setHardpoint(slot, type)`, `unlockEmplacement(id)`. Automation switches go through `updateSettings`                                                                                                             |
| [src/engine/events.ts](src/engine/events.ts)                              | `hardpoint.open`, `emplacement.placed`, `emplacement.unlocked`, `fusion.slam` (UI-emitted), `auto.turret`, `auto.pack`, `colossus.arrive`, `colossus.crack`, `colossus.defeat`                                                      |
| [src/engine/economy.ts](src/engine/economy.ts)                            | `Mods.damage` (`DamageMods`: lode damage only, never Dust) and `Mods.fusion`. The lode system already applies every `DamageMods` field                                                                                              |
| [src/engine/systems/types.ts](src/engine/systems/types.ts)                | `bulkOpened` hook; `ctx.buyMine`, `ctx.buyPacks`, `ctx.applyGem`; `auto` flag on `buyMine` / `buyPack` action events                                                                                                                |
| [src/engine/systems/](src/engine/systems/index.ts)                        | Stubs `emplacements` (Y1), `fusion` (Y3), `automation` (Y4), `colossus` (Y5). `emplacementView` and `colossusView` are real so UI can render fixtures                                                                               |
| [src/engine/store.ts](src/engine/store.ts)                                | `Derived.emplacements`, `Derived.colossus`; Refine records `bestRunDust`                                                                                                                                                            |
| [src/engine/phase2-fixtures.ts](src/engine/phase2-fixtures.ts)            | `phase2FixtureState`, `FIXTURE_LOADOUTS`, `fixtureColossus`, `fixtureBulkWithFusion` for UI labs                                                                                                                                    |
| [src/persistence/migrations.ts](src/persistence/migrations.ts)            | Migration 2 to 3 (defaults only). Real v2 save in `src/persistence/fixtures/save-v2.json`                                                                                                                                           |

With an empty ring and no Phase 2 perks or upgrades, the simulator output is identical to schema 2.

### Turret expansion contract (schema 4, T0)

Plan: https://claude.ai/artifact/W9ytir9Twm2mVm8sZk3TGM (Gem Sockets, Armory Marks, Volley, battery polish).

| File                                                                                       | Contains                                                                                                                                                                                                                                                        | Owner after T0                                                                                                    |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [src/content/types.ts](src/content/types.ts)                                               | `FOCUS_SOCKET_COUNT`, `FOCUS_SOCKET_UNLOCKS`, `FOCUS_RARITY_POINTS`, `FOCUS_STAR_BONUS`, `FOCUS_RADIANT_MULT`, `FocusElementDef`, `Content.focusElements`, `MARK_MAX`, `MARK_COSTS`, `EmplacementDef.marks`                                                     | contract                                                                                                          |
| [src/content/focus.ts](src/content/focus.ts)                                               | Six socket elements at plan numbers                                                                                                                                                                                                                             | T1                                                                                                                |
| [src/content/emplacements.ts](src/content/emplacements.ts)                                 | Mark step and Mark III / V text per type                                                                                                                                                                                                                        | T2                                                                                                                |
| [src/engine/types.ts](src/engine/types.ts)                                                 | `SocketsState`, `ArmoryState`, `VolleyState` (`run.volley` replaces `run.vein`), `Settings.automation.volley`, `Stats.volleysFired` / `marksBought`, `SocketView`, `VolleyView`, `BatteryView`, `DamageChainLink`, `ArmoryView`, goal kinds `socket` and `mark` | contract                                                                                                          |
| [src/engine/actions.ts](src/engine/actions.ts)                                             | `setSocket(slot, gemId)`, `buyMark(type)`, `fireVolley()`                                                                                                                                                                                                       | contract                                                                                                          |
| [src/engine/events.ts](src/engine/events.ts)                                               | `socket.open`, `socket.set`, `mark.bought`, `volley.ready`, `volley.fire`, `volley.end`, `seam.struck`                                                                                                                                                          | contract                                                                                                          |
| [src/engine/economy.ts](src/engine/economy.ts)                                             | `DamageMods` gains `tapMult`, `offlineMult`, `critBonus`, `bossTimeS`, `volleyMult`, `armorPierce`, `nextLodeChip`, `geodeBestTier`, `geodeSealed`, `colossusBossMult`; `Mods.volley` replaces `Mods.vein`; `volleyActive`                                      | contract                                                                                                          |
| [src/engine/systems/lode.ts](src/engine/systems/lode.ts), `colossus.ts`                    | Apply every new `DamageMods` field at its neutral default; core Dust divides by them (no new Dust income)                                                                                                                                                       | contract                                                                                                          |
| [src/engine/systems/types.ts](src/engine/systems/types.ts)                                 | `preTick` hook (before income); `setSocket`, `buyMark`, `fireVolley` action events                                                                                                                                                                              | contract                                                                                                          |
| [src/engine/systems/sockets.ts](src/engine/systems/sockets.ts)                             | Stub `setSocket`; real `socketPoints`, `socketView`                                                                                                                                                                                                             | T1                                                                                                                |
| [src/engine/systems/armory.ts](src/engine/systems/armory.ts)                               | Stub `buyMark`; real `markCost`, `armoryView`                                                                                                                                                                                                                   | T2                                                                                                                |
| [src/engine/systems/volley.ts](src/engine/systems/volley.ts)                               | The Overcharge timer moved from store.ts (identical); stub `fireVolley`; real `volleyView`                                                                                                                                                                      | T3                                                                                                                |
| [src/engine/battery.ts](src/engine/battery.ts), [src/engine/store.ts](src/engine/store.ts) | `Derived.battery` (rank, true fire rate, twin, crits, heat, Volley, sockets, damage chain), `Derived.armory`; `seam.struck` on a turret purchase                                                                                                                | contract                                                                                                          |
| [src/engine/turret-fixtures.ts](src/engine/turret-fixtures.ts)                             | `turretFixtureState` (presets early, mid, maxed), `fixtureSockets`, `fixtureArmory`, `fixtureVolley`                                                                                                                                                            | contract                                                                                                          |
| [src/persistence/migrations.ts](src/persistence/migrations.ts)                             | Migration 3 to 4 (vein to volley, sockets opened from records). Real v3 save, mid-Overcharge, in `src/persistence/fixtures/save-v3.json`                                                                                                                        | contract                                                                                                          |
| [src/ui/turrets/](src/ui/turrets/index.ts)                                                 | The battery, moved from `src/ui/screens/`. `look.ts` (`BatteryLook`, `lookFromBattery`); `render/index.ts` drives `render/base-layer.ts`, `bolts.ts`, `impacts.ts`, `volley-fx.ts`; `TurretLab.tsx`                                                             | base-layer, sprites.ts, ranks.ts: T4. bolts, impacts, pops in Turrets.tsx: T5. VolleyButton.tsx, volley-fx.ts: T3 |
| [src/ui/screens/MineScreen.tsx](src/ui/screens/MineScreen.tsx)                             | Mount slots `VolleyButton` (T3), `SocketStrip` (`src/ui/sockets/`, T6), `BatteryEntry` (`src/ui/battery/`, T8). They render nothing yet                                                                                                                         | T0 only                                                                                                           |

Lab: `?debug&lab=turrets&turrets=60&rank=6&rate=10&twin=1&crit=0.3&crittier=2&sockets=ember,storm,lumen&volley=charge|ready|fire&fill=0.5`
drives the Mine battery from a mock look, never the save.

With empty sockets, every Mark at I and Auto-Volley on, the simulator output is identical to schema 3, and
the Mine's base canvas is pixel-identical to main.

Stubs throw `NotImplementedError`. `createInitialState`, the RNG, the emitter and the formatter
are real so UI threads can render and test against them now.

Changing a contract file is a contract change: say so in the PR title and tell the other threads.

T10 (integration and balance) tuned the numbers in the contract files: `MARK_COSTS` 1,000 / 10,000 /
100,000 / 1,000,000, sockets 1 and 3 open at depth records 30 and 130. Mark step 20% of Mark I numbers (Resonator 15%),
Storm 2%, Umbra 0.25 s and Lumen 3.5% per point, and the first-socket Family pack one tier under the
best. `src/engine/turret-guardrails.test.ts` holds a full Mark V ring to at most 3x Mark I lode damage
and three 24-point sockets to at most 4 depths. Results and remaining misses: docs/design.md
"Turret expansion balance". Experiment flags on `npm run balance`: `--only sockets|armory|volleys`,
`--mark-costs`, `--focus storm=0.02,...`, `--socket-depths 30,100`, `--boss-hp`, `--first-seed`.

### Boosters from fragments (schema 9)

Dallas, 2026-12-16: boosters replace the x2-per-set booster cards. Completed sets pay booster
fragments by size (`SET_FRAGMENTS`: Commons/Rares 1, family Complete, Rainbow and Spectrum 3,
Treasury, Museum and Concord 5, Atlas 10); rare drops add more (Relic packs 3%, Elemental
packs 2%, the first win over each depth-50 boss, every Colossus). Five fragments form a booster: it rolls
a rarity (Rare 55%, Epic 30%, Legendary 12%, Mythic 3%; Legendary pity after 5), deals three of the
14 effects and the player keeps one. Copies stack. Boosters survive Refine and Attune.

| File                                                                              | Contains                                                                                                                |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [src/content/boosters.ts](src/content/boosters.ts)                                | Effect pool and values by rarity, odds, pity, `SET_FRAGMENTS`, `BOOSTER_DROPS`, `BOOSTER_FRAGMENT_COST`                 |
| [src/engine/types.ts](src/engine/types.ts)                                        | `BoostersState` (`state.boosters`), `OwnedBooster`, `BoosterOffer`, `BoosterFragmentSource`                             |
| [src/engine/boosters.ts](src/engine/boosters.ts)                                  | `fragmentStatus`, `boosterTotals`, `applyBoosterMods` (called by `computeBaseMods` before the luck and crit clamps)     |
| [src/engine/systems/boosters.ts](src/engine/systems/boosters.ts)                  | Drops, offers (`rollBoosterOffer`), `chooseBooster`                                                                     |
| [src/engine/economy.ts](src/engine/economy.ts)                                    | `Mods.turretBoost` (Overdrive), `dustBoost` (Windfall), `newGemChance`, `startTurrets`, `DamageMods.colossusMult`       |
| [src/engine/actions.ts](src/engine/actions.ts), [events.ts](src/engine/events.ts) | `chooseBooster(pick)`; `booster.fragment`, `booster.offered`, `booster.formed`                                          |
| [src/persistence/migrations.ts](src/persistence/migrations.ts)                    | Migration 8 to 9 (empty `boosters`). Real v8 save in `src/persistence/fixtures/save-v8.json`                            |
| [src/ui/boosters/](src/ui/boosters/)                                              | `BoosterForge` (fuse, deal, pick), `FragmentMeter`, `BoosterStrip` (Power panel). `facet.boosters.defer` = no auto-open |

Windfall multiplies Dust only: `baseIncome` takes `dustBoost` and `Mods.damage.mult` divides it back
out, so lode damage is unchanged and core Dust still grows. `ECONOMY.boostersOn = 0` (`npm run balance
-- --boost 0`) turns every effect off for the pacing guards.

## Work packages

| WP  | Deliverable                                                                                | Depends on      | Done when                                                 |
| --- | ------------------------------------------------------------------------------------------ | --------------- | --------------------------------------------------------- |
| WP0 | This scaffold                                                                              | nothing         | CI green on main, blank app deploys                       |
| WP1 | Content: 132-gem catalog, pack tables, upgrades, perks, sets, relic effects                | WP0             | `validateContent` passes, every family has 6/5/4/3/1/1    |
| WP2 | Economy engine: tick, buy/open, luck, pity, shatter, trees, Refine, simulator              | WP0, WP1 schema | Unit tests per action, simulator reproduces a seeded run  |
| WP3 | Pack opening UI: reveal state machine, flips, rarity juice, particles, bulk grid           | WP0             | Runs against mocked `openPack` results in the debug panel |
| WP4 | Collection screen: family grid, silhouettes, stars, badges, set panel                      | WP0             | Renders full and empty collections from fixtures          |
| WP5 | App shell: bottom nav, HUD, Mine, Upgrades, Refine, Settings screens                       | WP0             | Every screen reachable, actions dispatch to the store     |
| WP6 | Persistence and offline: serialize, migrations, adapter, export/import, welcome-back modal | WP0             | Round-trip, migration and offline maths tests             |
| WP7 | Art: SVG gem generator (8 cuts), 5 pack illustrations, rarity/tier tokens                  | WP0             | Gallery page shows all 132 gems and 5 packs               |
| WP8 | Audio: Web Audio module, lazy load, event-to-clip map, placeholder clips                   | WP0             | Every event plays a sound in the debug panel              |
| WP9 | Integration and balance: wire engine into UI, tune against pacing table                    | WP1–WP8         | Pacing within 25% of targets, no console errors, deployed |

WP1–WP8 run in parallel on their own branches and PRs against `main`. Each PR must keep
`npm run check` green.

### Phase 2 work packages (expansion plan features 11–14)

Y0 (this contract) merges first. Y1–Y6 run in parallel and touch only the files listed. Y7 starts
when Y1, Y3, Y4 and Y5 have merged.

| WP  | Deliverable                                                                                                         | Owns                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Y1  | Emplacements engine: damage mods per type, Gatling / Prism Lance state, unlocks, hardpoint opens, two actions, view | `systems/emplacements.ts`, `content/emplacements.ts`, `systems/goals.ts` (hardpoint goal)                                    |
| Y2  | Emplacements UI: hardpoint ring, 3x pixel turrets, beams / tracers / arcs, Resonator links, picker sheet            | new `src/ui/emplacements/`, one mount in `MineScreen.tsx`                                                                    |
| Y3  | Fusion Press: Refinery node, Crucible relic, fusion engine, bulk grid fusion animation                              | `systems/fusion.ts`, `content/upgrades.ts`, `content/relics.ts`, `src/ui/opening/BulkGrid.tsx`, `PacksScreen.tsx`            |
| Y4  | Automation perks: Foreman, Quartermaster, Auto-Challenge, Deep Start; switches in Settings                          | `systems/automation.ts`, `content/perks.ts`, `systems/lode.ts` (Deep Start helper), `RefineScreen.tsx`, `SettingsScreen.tsx` |
| Y5  | Colossus: arrival, damage (live, taps, offline), cracks, kill, second HP bar and kill moment                        | `systems/colossus.ts`, `content/colossus.ts`, new `src/ui/colossus/`, one mount in `MineScreen.tsx`, `WelcomeBack.tsx` line  |
| Y6  | Audio and haptics for the 9 Phase 2 events plus per-type fire sounds                                                | `src/ui/audio/` (new `clips-phase2.ts`), `src/ui/opening/useHaptics.ts`                                                      |
| Y7  | Integration and balance: simulator / balance player use all four features, guardrails on 3 seeds, phase2 e2e        | `src/engine/balance.ts`, `simulator.ts`, tuning, cross-package cleanup                                                       |

### Elemental Realms work packages (schema 5, E0)

E0 (this contract) set `SCHEMA_VERSION` to 5 and added: six elemental families (`ELEMENTAL_FAMILIES`), the
`elemental` pack tier, cuts droplet/spire/ingot, set conditions `concord`/`atlas`, `REALMS`, `REALM_RULES`,
`RealmDef`, `EssencePerkDef`, `GameState.realm`, `RunState.rules`, `Mods.realm`, the rule fields on
`DamageMods` (`bossHpMult`, `weakTapPauseS`, `armorShedS`, `erosionPerS`, `chevronRateMult`,
`chevronDamageMult`, all neutral), actions `attune`/`buyEssencePerk`/`collectSeeds`, events
`attune.start`/`attune.done`/`sigil.earned`/`seed.planted`/`seed.ripe`/`essence.perk`, and hooks
`lodeBroken`/`attune`. Every `Record<Family, …>` has a placeholder row. With no elemental gems in
`CONTENT`, the simulator and balance output are byte-identical to schema 4. A real v4 save
(`src/persistence/fixtures/save-v4.json`, 20/20 sets) loads through migration 4 to 5.
Fixtures: `fixtureRealmContent(CONTENT)` (120 placeholder gems, 20 sets), `realmFixtureState(content, { state })`
with `state` in `REALM_FIXTURE_STATES` (locked, near, ready, or a realm id).

| WP  | Deliverable                                                                                   | Owns                                                                                                    |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| E1  | Content: 120 elemental gems, 20 sets, realm and Essence perk text, elemental pack table       | `src/content/realms.ts`, new `src/content/gems-elemental.ts`, `sets.ts`, `packs.ts` (elemental row)     |
| E2  | Realm engine: `planAttune`, `buyEssencePerk`, Essence and cycle Prisms, realm boss, pack pool | `systems/realm.ts`, `economy.ts` (Prism functions), `systems/packs.ts`, sole owner of `systems/lode.ts` |
| E3  | Realm rules: Burn, Flow, Freeze, Growth (Seeds), Erosion, Temper, Sigils at 25%               | `systems/realm-rules.ts` (fills `Mods.damage` rule fields, `lodeBroken`, `collectSeeds`)                |
| E4  | Gem art for 6 families and 3 cuts, elemental pack art                                         | `src/ui/art/`                                                                                           |
| E5  | Realms screen: gates, Attune confirm, Essence perks, Sigils                                   | new `src/ui/realms/`, `nav.ts` (`realms` screen)                                                        |
| E6  | Mine visuals per realm: tint, rule FX, Seeds                                                  | new `src/ui/mine/realm/`, one mount in `MineScreen.tsx`                                                 |
| E7  | Attune sequence (the transition between `attune.start` and `attune.done`)                     | new `src/ui/attune/`                                                                                    |
| E8  | Audio and haptics for the 6 new events and rule sounds                                        | `src/ui/audio/`                                                                                         |
| E9  | Integration and balance (starts when E1, E2, E3 merge)                                        | `balance.ts`, `simulator.ts`, tuning, cleanup                                                           |

Stubs throw `NotImplementedError` naming the owner (`'E2 realm engine'`, `'E3 realm rules'`). Only E0 edits contract files;
E1–E8 report needed contract changes to E9.

### Realms of 120 gems (schema 8, R0)

Plan: section "Revision 2026-12-15: 120 gems per realm" of https://claude.ai/artifact/E4uikcHwLB2cAUrU5djLLR.
Each realm mirrors the surface: six families of 20 (one per surface column), 120 gems and 20 sets.

R0 (this contract) set `SCHEMA_VERSION` to 8 and added: 36 `ELEMENTAL_FAMILIES` (realm-major), `REALM_FAMILIES`
(six per realm, column order), `FAMILY_NAMES`, `pairedSurfaceFamily`, `realmOfFamily` for all 36, `withRealmFamilies`
(fills look/audio tables from the first-build rows), `RealmDef.families` (replaces `family`), set conditions
`realmSpectrum`/`realmTreasury` (`realmSets(realm)` builds a realm's 20 sets; the Treasury pays `<realm>-sigil`),
`FocusElementDef.realm` + `focusElementFor` (one socket element per realm), `GemDef.placeholder`,
`SETS_PER_REALM`, `GEMS_PER_REALM`, `RealmGateView.families`/`spectrum` (owned/total over 120),
`ELEMENTAL_WEIGHT_MULT` 1 (cycle Prism curve rescaled to match). The 30 new families ship as placeholder gems
(`src/content/gems/placeholder.ts`) with **final ids** `<family>-<rarity>-<n>`. Migration 7 to 8 keeps every Sigil
and rescales `realm.cycleScoreBase`; real v7 save in `src/persistence/fixtures/save-v7.json`.
`REALM_FAMILY` (one family per realm) and `RealmDef.pairedFamily` stay as deprecated first-build keys until R9.
The surface sim is unchanged.

R7 (realm engine) moved every realm system to the six families: drop pool (`inPlayFamilies`), realm card slot and
Elemental packs draw from all six (cached pools in `packs.ts`), the realm Mine is a 6-layer cycle of the realm's
families (`layerCycle`; every realm boss is a realm boss), realm score is the six families (`realmScore`, cycle
Prism curve E9's scaled by 6: 840/366), paired mastery per column, socket points summed per realm element
(`socketElementPoints`), Head of the Line grants the realm's 36 Commons, Seeds seal to the layer's Nature family,
Elemental gems trophies 60/180/360/540/720, milestones every 10 gems to 250 then every 30 (45 steps).

| WP    | Deliverable                                                                                                                                                                                        | Owns                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1-R6 | One realm each (Fire, Water, Ice, Nature, Sand, Metal): 100 gems in its 5 new family files (names, cuts, palettes, flavour; keep the ids, drop `placeholder`); optional set rewording              | `src/content/gems/<family>.ts` for that realm's five new families                                                                                           |
| R7    | Realm engine: drop pool over six families, 6-layer realm Mine cycle, realm score over six families + surface Prism formula, socket element per realm, per-family pairing, trophies, milestone step | `systems/realm.ts`, `systems/realm-rules.ts`, `systems/lode.ts`, `systems/packs.ts`, `economy.ts` realm functions, `content/achievements.ts` (realm tracks) |
| R8    | Collection and Realms UI: realm view grouped by six families, n/120, Spectrum/Treasury, Power rows, windowed grid for 853 gems                                                                     | `src/ui/collection/`, `src/ui/realms/`                                                                                                                      |
| R9    | Integration and balance (when R7 + three content packages merge): retune `REALM_TUNING`, realm lode HP for x2^20 boosters, remove deprecated keys, assert no `placeholder` gems                    | `balance.ts`, `tuning.ts`, `e2e/`                                                                                                                           |

## Mobile rules

- Portrait only. The shell hides itself and shows a rotate hint in short landscape viewports.
- Layout: HUD (top) / scrolling screen / bottom nav, max width 480 px, `100dvh`.
- Use pointer events, not mouse events. Hover is optional juice, never required to play.
- Animations: CSS transforms and opacity only. Particles on one canvas, pooled, 60 fps cap,
  disabled under `prefers-reduced-motion`.
- Keep `npm run size` green. Lazy-load audio clips and anything else not needed for first paint.

## Native builds (Capacitor)

The web/PWA build is the primary dev target. Native store builds wrap the same `dist/` with
Capacitor; `ios/` and `android/` are generated projects and are committed.

```
npm run build:native   # vite build + cap sync (copies dist into both native projects; Node >= 24)
npm run cap:ios        # then open in Xcode (macOS only)
npm run cap:android    # then open in Android Studio
```

Native-only features go behind `src/ui/platform/`: haptics, save storage (Preferences), and
`shell.ts` (status bar, splash hide after first paint, Android back button stack via
`onBackButton`, `onAppPause`/`onAppResume`). Every platform call has a web fallback so the Pages
build keeps working. Do not import `@capacitor/*` outside `src/ui/platform/`.

Icons and splash screens are generated from the WP7 gem art: `npm run assets:native`.
CI (`.github/workflows/native.yml`) builds a debug APK and an unsigned iOS archive on every push to
`main`; `v*` tags also build signed store binaries once the signing secrets exist. Store
listing, privacy answers and the release checklist: [docs/store/](docs/store/README.md).

### Pack volume and Lustre (no schema change)

Packs are scarce on purpose, so that a pull is worth reading (Dallas, 2026-12-16).

| Rule                                                                                                                                                              | Where                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Pack supply: the Dust tiers share a supply of one pack per 60 s of run time (bank 5, 3 at run start). Buying ahead of it adds `x + x^3 / 0.6` price steps.        | `PACK_SUPPLY`, `economy.packSupplyDebt`, `packsAhead`, `packPrice(pack, mods, bought, ahead)`, optional `RunState.packHeat` |
| A boss pays one pack, Family-sealed to its layer. A repeat win and a Geode take theirs from the supply. Deep Start pays no packs.                                 | `ECONOMY.bossPackCount`, `ECONOMY.deepStartPacks`, `economy.takeSupplyPack`                                                 |
| Surface cards lean to unowned gems of the rolled rarity (50%); every attuned pack carries a realm card.                                                           | `ECONOMY.newGemBias`, `REALM_TUNING.realmSlotChance`                                                                        |
| Pity counts are divided by 6; tiers unlock after 8 / 7 / 6 packs.                                                                                                 | `ECONOMY.pityDivisor`, `src/content/packs.ts`                                                                               |
| Lustre: each duplicate after Radiant is a level; a gem gives x(1 + `LUSTRE_STEP[rarity]` x level) lode damage in its family layers, and a family's gems multiply. | `systems/radiant.ts`, `Mods.damage.lustre`                                                                                  |
| Every revealed card carries the rung it moved (`RevealedCard.step`: new, star, Radiant charge, Lustre).                                                           | `engine/types.ts` `CardStep`, `ui/opening/Card.tsx` `stepText`                                                              |
