# Idle Pack Game: Design Document and Build Plan
 · 
## Summary and recommendation
Build Facet (working title): a single-page browser idle game where mines produce Dust, Dust buys gem packs, opened gems fill a permanent collection that multiplies income, and a Refine prestige converts collection score into Prisms for permanent perks. The collectibles are cut gemstones and relics, which keeps the currency, the collection and the art in one visual language and lets every asset be generated as SVG shapes with glow, no character art.
Stack: TypeScript, Vite, Preact with signals for the UI, DOM plus CSS animations for packs and cards, one canvas layer for particles, localStorage saves. No backend. The simulation is a pure engine module with no DOM access so that economy, UI, persistence and effects can be built in parallel threads against one shared state contract.
Design principles, in priority order:
- The pack opening is the product. Everything else exists to make the next pack feel earned and the reveal feel good.
- Numbers always go up. Nothing the player owns is ever taken away except by their own prestige, and the collection survives prestige.
- Every session ends with a goal in sight: the next pack tier, the next set bonus, the next Refine threshold.
- No real money, no timers that gate play. Keys are the only scarce currency and are earned, never bought.
## Core loop
The loop is Dust in, gems out, multipliers back in. One cycle takes about 30 seconds early and about 10 minutes before the first Refine.
- Turrets (mines in the engine) produce Dust every tick. Dust per second is turret output times the collection multiplier times upgrade multipliers.
- Seams are the in-run compounding Dust sink. Turrets cost 95 x 1.345^(n-1) Dust, and every 5 turrets bought strike a deeper seam that multiplies all turret output by 2.1, so turret output is turrets x 2.1^floor(turrets / 5). Turret costs outgrow the seam payoff, so each seam takes longer than the last. Resets on Refine.
- Dust buys packs. A tier's Dust price rises per pack of that tier bought in the run (reset on Refine) and is multiplied by (1 + Prisms earned)^4.
- Packs open into gems. A pack holds 2 to 6 gems rolled from the tier's rarity table. Each gem is a unique entry in the catalog.
- Gems join the collection. A new gem adds its permanent bonus. A duplicate adds a star to that gem (up to 5) and shatters into Shards.
- Shards buy upgrades in three trees: Mining, Packs, Refinery.
- Refine when collection score passes the threshold. Dust, Shards and tree upgrades reset. The collection, stars and Keys persist. Prisms are granted and spent on permanent perks.
Secondary loops that feed the main one:
- Tapping the active mine gives a burst of Dust, for the first few minutes of a run. It is cosmetic after upgrades scale.
- Collection milestones (every 10 unique gems, every completed family) grant Shards and occasionally Keys.
- Relic packs, bought only with Keys, drop relics: unique gems with rule-changing effects.
The player's attention is held by the reveal, so the engine decouples opening from buying. Bought packs queue up unopened. The player can open one at a time with full animation, or open 10 at once with a summary screen.
The collection feeds income directly, duplicates feed upgrades, and Refine converts a grown collection into permanent perks.
## Currencies
Four currencies, each with one job. None is purchasable with real money.
Currency
Role
Sources
Sinks
Resets on Refine
Dust
Main soft currency, the idle number
Mines per second, mine taps, offline earnings
Packs (Rough to Royal), mine purchases
Yes
Shards
Crafting and upgrade currency
Duplicate gems shatter (1 / 3 / 10 / 40 / 200 / 1,000 by rarity), collection milestones
Upgrade trees, crafting a chosen gem
Yes
Prisms
Prestige currency
Refine: floor(e ^ ((collection score - 640) / 600)) minus Prisms already earned
Permanent perks: income, luck, offline cap, auto-opener
No
Keys
Scarce, earned only
1 per completed family, achievements, 10% drop from Royal packs, 1 per Refine
Relic packs (3 Keys each), reroll one gem in a pack (1 Key)
No
Rules that keep the economy honest:
- Dust uses big-number formatting from 1e6 upward (1.00M, 2.50B, 1.20e15). Internally all currencies are plain doubles until 1e308 is a real risk, which it is not before the planned end of content.
- Shard yield per duplicate scales with rarity so that late Common duplicates stay worthless and Legendary duplicates stay exciting.
- Keys never drop from Dust-bought packs below Royal, so they cannot be farmed by spamming cheap packs.
- Crafting a chosen gem costs 20 times its shatter value in Shards. It exists so the last gem of a family is never a lottery.
## Packs and rarity tables
Five pack tiers. Higher tiers cost more, hold more gems and shift weight toward high rarities. A tier unlocks when the player has opened a set number of packs from the tier below, so unlocks are paced by play, not only by Dust.
Tier
Price
Gems per pack
Unlock
Common
Uncommon
Rare
Epic
Legendary
Mythic
Rough
30 Dust (+60% per pack this run)
2
Start
70%
25%
5%
0
0
0
Polished
9,700 Dust (+41% per pack this run)
3
11 Rough opened
50%
32%
15%
3%
0
0
Brilliant
370,000 Dust (+51% per pack this run)
4
6 Polished opened
30%
35%
24%
9%
2%
0
Royal
910,000 Dust (+50% per pack this run)
5
8 Brilliant opened
10%
25%
35%
20%
8%
2%
Relic
3 Keys
3 plus 1 relic
1 Refine
0
0
30%
40%
22%
8%
Per-gem weights are rolled independently per slot, then the pack's guaranteed slot is applied: Polished and above guarantee at least one Rare, Royal guarantees at least one Epic. Relic packs always contain exactly one relic.
Pity counters, one per tier, so a dry streak cannot run forever:
- Brilliant: a Legendary is forced on the 60th pack without one.
- Royal: a Mythic is forced on the 80th pack without one.
- Pity counters persist through Refine.
Luck upgrades shift weight by moving a flat percentage from Common and Uncommon into the top two available rarities of that tier. Luck is capped at moving 30 points total so that Royal never degenerates into a Legendary vending machine.
Catalog. 6 families of 20 gems each (120 gems) plus 12 relics, 132 entries at launch. Families: Ember (ruby, garnet, fire opal), Tide (sapphire, aquamarine, lapis), Verdant (emerald, jade, peridot), Storm (amethyst, tanzanite, fluorite), Umbra (onyx, obsidian, black diamond), Lumen (diamond, moonstone, pearl). Each family has 6 Common, 5 Uncommon, 4 Rare, 3 Epic, 1 Legendary, 1 Mythic. Every gem has a name, family, rarity, cut shape (one of 8 SVG silhouettes), colour pair, and a one-line flavour text.
## Collection and set bonuses
The collection is the only thing that survives Refine, so it is where long-term power lives. Every bonus is multiplicative with the others.
Per-gem bonus. Each unique gem owned adds a flat percentage to Dust income: Common 1%, Uncommon 2%, Rare 5%, Epic 12%, Legendary 30%, Mythic 75%. Stars from duplicates add 20% of that gem's bonus per star, so a 5-star Legendary is worth 60% instead of 30%. The collection multiplier is 1 + summed bonus (linear since the economy pass; Seams amplify it, see Mining).
Set bonuses. Completing a rarity row within a family, or a whole family, unlocks a named perk rather than more percent, so completion feels different from grinding.
Set
Condition
Perk
Family Commons
All 6 Commons of one family
Shards from that family's duplicates x2
Family Rares
All 4 Rares of one family
+1 gem per pack from the next tier up, once per run
Family complete
All 20 gems of one family
1 Key, plus a family perk (Ember: tap bursts x5; Tide: offline cap +4 h; Verdant: Shard yield +50%; Storm: luck +5 points; Umbra: pack prices -15%; Lumen: Prism gain +20%)
Rainbow
One Mythic from every family
Royal packs guarantee a Legendary
Museum
All 120 gems
Unlocks Relic packs without needing a Refine, and the Mythic pity drops to 40
Relics are 12 Mythic-tier gems that change rules instead of adding percent. Examples: Hourglass Shard (offline earnings at 100% rate), Twin Prism (every 10th pack is duplicated), Miner's Lantern (taps count as 1 second of income), Philosopher's Geode (Common duplicates shatter into Dust equal to 10 seconds of income instead of Shards).
Collection screen. A grid by family, with rarity rows and empty silhouettes for unowned gems, so the gaps are visible. Each owned card shows stars and a tooltip with bonus, flavour text and when it was first found. A "new" badge persists until the card is viewed. Collection score shown at the top: sum of (rarity weight x (1 + stars x 0.2)) with weights 1, 2, 5, 12, 30, 75. This score drives Refine.
## Upgrade trees
Three trees bought with Shards, each 8 to 10 nodes, linear with one branch. Costs follow cost = base x 1.6^level for repeatable nodes. All three reset on Refine. A fourth tree, Prism perks, is permanent and described under Refine.
Tree
Node
Effect
Levels
Base cost (Shards)
Turrets
Rapid Fire (root)
Fire rate +25% per level (additive)
25
5
Turrets
Overclock (after Rapid Fire)
Fire rate x1.1 per level (compounding)
10
250 (x2.5/level)
Turrets
Twin Barrels (after Overclock)
2 bolts per shot
1
5,000
Turrets
Crit Cores (after Rapid Fire)
+3% crit chance per level, crit = 4x Dust, cap 30%
10
120 (x2/level)
Turrets
Hot Bolts (after Crit Cores)
Crit +1x Dust per level
3
1,500 (x3/level)
Turrets
Extra Turret (after Rapid Fire)
Adds a turret, each turret is +100% base output
5
50
Turrets
Steady Hands (after Rapid Fire)
Tap burst = N seconds of income
10
10
Turrets
Overcharge (after Extra Turret)
Every 60 s turrets fire 10x for 5 s
1
300
Packs
Bulk Discount
-5% pack price per level
10
8
Packs
Extra Slot
+1 gem per pack, all tiers
2
400
Packs
Lucky Cut
Luck +3 points per level (see pack section cap)
10
25
Packs
Quick Tear
Reveal speed x1.5 per level, enables skip
3
15
Packs
Auto-Opener
Opens one queued pack every 10 s, no animation, toast summary
1
1,000
Refinery
Fine Grinder
+20% Shards from duplicates per level
10
12
Refinery
Crafting Bench
Unlocks crafting a chosen gem for Shards
1
200
Refinery
Cheaper Craft
Craft cost -10% per level
5
150
Refinery
Star Polish
Duplicates past 5 stars give Shards x3
1
800
Design intent: Mining is what the player buys in the first five minutes, Packs is the mid-run tree that changes how often the reveal happens, and Refinery is what turns dead duplicates into progress. Auto-Opener is placed late and is deliberately boring on purpose, so that manual opening stays the high-value action for most of a run.
## Refine (prestige)
Refine is available once collection score reaches 300, which is roughly 25 to 40 unique gems including a few Rares. The first Refine should land 45 to 90 minutes into play.
What resets: Dust, Shards, all three Shard trees, mine count, pack unlock progress (Polished stays unlocked after the first Refine). What persists: the collection and stars, Keys, Prisms, pity counters, achievements, relics.
Prisms granted = floor(e ^ ((score - 640) / 600)) minus Prisms already earned from score: 1 Prism at score 640, and every ~416 more score doubles the total (about 60 by score 3,100, more for a fully starred collection). Exponential in score keeps the score needed per doubling constant, so early Refines don't bunch up the way a power curve made them. Repeated Refines at the same score give nothing. A Refine also grants 1 Key. Dust pack prices are multiplied by (1 + Prisms earned) ^ 4, so carried-over income doesn't let every later run rush the pack ladder.
Prism perks (permanent, cost in Prisms):
Perk
Effect
Levels
Cost per level
Head Start
Begin each run with 100 x level Dust and Rough packs pre-queued
10
1
Prism Light
+50% Dust income per level
20
2
Long Shift
Offline cap +4 h per level (base 8 h)
4
3
Night Crew
Offline rate +10 points per level (base 50%)
5
3
Skip the Rough
Start runs with Polished unlocked, then Brilliant at level 2
2
5
Clear Cut
Mythic chance in Royal +0.5 points per level
4
8
Auto-Opener Mk II
Auto-Opener runs offline and opens 1 pack per 10 s of absence
1
15
The second run should reach the first run's end point in about a third of the time. Target: Refine 1 at 60 min, Refine 2 at 90 min total, Refine 5 at about 5 hours, Museum (all 120) around 20 to 30 hours of play.
## Pack opening sequence and juice
A single manual open runs about 3 seconds for a Rough pack and up to 8 seconds for a Royal pack with a Mythic. Every step is skippable by click, and Quick Tear shortens the stagger. The sequence is a state machine in the UI layer; the engine has already rolled the contents before the animation starts, so the reveal never waits on logic.
- Idle. The pack sits centred, slow 3-degree sway, tier-coloured rim light. Hovering tilts it toward the cursor (CSS perspective transform) and raises the glow.
- Pre-roll tell (0 to 400 ms). The pack shakes with amplitude scaled to the best rarity inside: none for Common/Uncommon, a small shake for Rare, a hard shake plus a colour pulse for Epic and up. Players learn the tell and it builds anticipation without spoiling which card.
- Tear (400 ms). The top of the pack splits along a jagged clip-path and the two halves fly up and fade. A burst of 20 to 40 Dust particles on the canvas layer.
- Fan (300 ms). Cards slide out face-down into an arc, staggered 60 ms each. Card backs are tier-coloured.
- Reveal (250 ms per card, left to right). Each card flips on Y. On landing, the rarity treatment fires:
- Common: flat flip, no sound beyond the base flip.
- Uncommon: green edge glow, soft chime.
- Rare: blue glow, rising chime, 6 sparkle particles.
- Epic: purple glow, screen shake 4 px for 150 ms, 30 particles, bass hit.
- Legendary: gold glow, time slows to 0.4x for 600 ms before the flip, radial flash, 80 particles, 3-note fanfare, the card scales to 1.15 then settles.
- Mythic: full-screen vignette to black for 300 ms, a prismatic beam from the card, slow flip at 0.25x, 200 particles, held chord, the card floats in place and the other cards dim. Mythic reveals are always last in the fan regardless of slot order.
- New vs duplicate. A new gem gets a "NEW" ribbon and a brief collection-slot icon flying to the nav. A duplicate shows "+1 star" or shatters: the card cracks along its cut lines and Shards count up in the HUD with a glass tinkle.
- Summary. Cards settle into a row with totals: new gems, stars, Shards. Buttons: Open next, Open 10, Collection. Enter or space triggers Open next.
Bulk open (10 at once) skips the fan and shows a sorted grid, highest rarity first, with the same per-rarity glow but no shake, no slow-mo. Legendary and Mythic still get their sound. Players who want the full animation keep opening singles.
Sound hooks. The engine emits named events and the audio module maps them to clips, so sound is replaceable without touching game code: pack.hover, pack.tell.{rare,epic}, pack.tear, card.flip, card.reveal.{common,uncommon,rare,epic,legendary,mythic}, card.new, card.shatter, hud.dust.tick, hud.shards.count, upgrade.buy, set.complete, refine.start, refine.done. Audio starts muted until first interaction (browser autoplay rule) and has a master toggle plus separate music and effects sliders.
Performance rules. Card animations are CSS transforms and opacity only, so they stay on the compositor. Particles live on one canvas sized to the viewport with a pool of 512 and are capped at 60 fps with requestAnimationFrame. A reduced-motion media query disables shake, slow-mo and particles but keeps the glow.
## Progression pacing
Targets for a first run with no Prism perks. Income figures are Dust per second after collection and tree multipliers. These are tuning targets, not promises; the engine exposes a headless simulation so that the balance thread can check them automatically.
Time into run
Income (Dust/s)
Pack tier available
Unique gems
Milestone
0 min
1
Rough
0
First pack bought at 10 s with taps
2 min
5
Rough
8
First Rare, first Shard upgrade
10 min
60
Polished
20
First Epic, Second Mine bought
25 min
2,000
Brilliant
40
First Legendary, first family Commons set
45 min
50,000
Brilliant
55
Collection score 300, Refine available
60 min
300,000
Royal
65
First Royal pack, Refine 1 recommended
Across runs:
Refine number
Total play time
Unique gems
Prisms held
1
1 h
65
1
2
1.5 h
80
3
3
2.5 h
95
6
5
5 h
110
14
8
12 h
120 (Museum)
30
12
25 h
120 at 5 stars, all relics
60
### Economy pass (2026-12-09)
Measured with `npm run balance` (3 seeds, 26 h). Player model: 2 taps/s early, 0.2 packs opened/s, buys a turret when it pays back in 2 min or pushes to the next seam when the push pays back in 10 min, buys the best unlocked pack tier when it costs at most 2 min of income (older tiers only as filler under 10 s of income), refines once Royal is reached and the gain is at least max(2, 0.6 x Prisms earned), or after 20 min without a top-tier purchase. First-run rows come from a run that never refines.

Changes: Seams (compounding Dust track) added; Deeper Shafts / Rapid Fire is additive (+25% per level) instead of compounding; collection multiplier power 1.55 to 1; pack prices, per-pack growth, unlock counts and gems per pack retuned (2/3/4/5); Prism formula changed to exponential in score; Dust pack prices scale with (1 + Prisms earned)^4.

| Checkpoint | Target | Before | Now |
| --- | --- | --- | --- |
| Polished / Brilliant / Royal unlock | 10 / 25 / 60 min | 6 / 24 / 58 | 10 / 19 / 48 |
| Income at 2 / 10 / 25 / 45 / 60 min | 5 / 60 / 2,000 / 50,000 / 300,000 | 8 / 36 / 109 / 651 / 2,199 | 2 / 114 / 3,604 / 43,236 / 488,510 |
| Unique gems at 2 / 10 / 25 / 45 / 60 min | 8 / 20 / 40 / 55 / 65 | 13 / 40 / 62 / 85 / 99 | 7 / 17 / 33 / 59 / 81 |
| Refine 1 / 2 / 3 / 5 / 8 / 12 (hours) | 1 / 1.5 / 2.5 / 5 / 12 / 25 | 1.34 / 1.39 / 1.47 / 3.6 / 8.2 / 14.4 | 1.00 / 1.56 / 1.97 / 2.92 / 8.87 / 18.3 |
| Unique gems at those Refines | 65 / 80 / 95 / 110 / 120 / 120 | 116 / 120 / 121 / 126 / 131 / 132 | 83 / 104 / 115 / 122 / 126 / 128 |
| Prisms at those Refines | 1 / 3 / 6 / 14 / 30 / 60 | 1 / 2.3 / 4.7 / 16 / 27 / 38.5 | 1 / 3 / 5 / 13.3 / 30.7 / 42.7 |

Still outside 25%: income at 2 / 10 / 25 / 60 min (the early curve is steeper than the table: seams come every few minutes early), gems at Refines 1 and 2 (+27% / +30%), Refine 5 at 2.9 h (-42%), Refines 8 and 12 (-26% / -27%), Prisms at Refine 12 (-29%). The run economy is very sensitive to turret cost growth: a 0.03 change moves 60-minute income by 2x or more, so retune in small steps and always on 3 seeds.

Tuning levers, in the order to pull them if pacing is off: pack prices and per-pack growth, turret cost growth and seam multiplier (ECONOMY in src/engine/tuning.ts), Prism price power, Prism formula, Shard yield per rarity, Refine threshold. Rarity tables are the last lever, since changing them changes how the game feels and not only how fast it runs.
End of planned content is 12 Refines. Beyond that the game keeps running (Prism Light has no hard cap in practice) but there is nothing new to find. A second catalog of 60 gems is the obvious content expansion and the data format should make adding one a content change only.
## Elemental Realms balance (E9)
Plan: https://claude.ai/artifact/E4uikcHwLB2cAUrU5djLLR. Measured with `npm run balance -- --realms` (balance player Attunes at 20/20 sets, takes Fire, Water, Ice, Nature, Sand, Metal in order, moves on at the Sigil or after 6 h without a new realm gem, buys Essence perks in table order, collects Seeds). Boosters at x2 per set, not counter-tuned.

Where realm cards come from (E9 changes): open pack slots draw surface families only; the realm slot fires on 1% of packs (`REALM_TUNING.realmSlotChance`); a realm boss pays an Elemental pack on 4% of wins (`bossElementalChance`), never for bosses Deep Start skips; Elemental packs cost x10,000 more per pack bought in a run (`PACK_PRICE_GROWTH.elemental`); geodes, Marks, Glints, Seeds and Quartermaster never use the Elemental tier; realm cards pick an unowned gem of their rarity half the time (`newGemBias`). Elemental pack weights 30/25/20/14/8/3. Cycle score counts only the attuned realm's family (surface stars and Radiants no longer feed realm Prisms); cycle Prisms = exp((score - 700) / 305). Attune stays open once the attuned realm has its Sigil, even at 0 Essence gain.

Results (seeds 1-3, 60 h, main after the hardpoint redesign):

| Measure | Target | Measured |
| --- | --- | --- |
| Pre-Attune sim | unchanged | unchanged (seed 1, 10 h) |
| Attune unlocks | 6-8 h | 0.7-1.0 h (x2 boosters; not tuned) |
| First Refine in a realm | 15-30 min | 3-4 min |
| Realm complete (time attuned there) | ~4 h | 1.4-11 h, mean ~5.9 h; the last Commons come last |
| New-gem share of cards | >= 10% | ~0% (about 1,000 packs opened per hour) |
| Prisms at a realm Sigil | ~60 | 52-64 (109-111 in the last realm, Essence perks owned) |
| Essence, first cycle | 2-3 | 2 |
| All six Sigils | 35-45 h | 32.4 / 26.0 / 49.8 h (mean 36.1) |
| Atlas (all 120) | ~50 h | same as six Sigils (Atlas is every family complete) |
| Depth per realm run | within 30 of the first realm | 300 -> 440 (elemental booster cards) |

## Realms of 120 gems balance (R9)
Schema 8: six families of 20 per realm (720 elemental gems). Same harness (`npm run balance -- --realms`, any `REALM_TUNING` number via `--realm-tune key=value,...`); the realm player now tracks all six families of the attuned realm.

Changes: realm cards that roll the new-gem bias take an unowned gem of the rolled rarity, else of the nearest lower rarity that has one. Luck drains Common weight, so before this the 36 realm Commons arrived last and a realm took 24-36 h with everything else done. `newGemBias` 0.5 -> 0.02 is now the main pacing lever (0.04 gave six Sigils at 22-29 h, 0.03 at 32 h, 0.015 at 55 h). Boosters (x2 per set, 20 sets per realm) are absorbed per finished realm: realm lode and boss HP and the Elemental pack price take x2^(20 x Sigils) (`sigilAbsorbSets`, `economy.realmBoostAbsorb`); without it the fourth to sixth realms took about 1 h each. Cycle Prisms keep R7's curve exp((score - 840) / 366). REALM_FAMILY, RealmDef.pairedFamily and RealmGateView.family are gone; realm-wide look tables are keyed by realm (`withRealmFamilies`), the UI's emblem family per realm is `src/ui/art/realm-emblem.ts`.

Results (seeds 1-3, 60 h):

| Measure | Target | Measured |
| --- | --- | --- |
| Realm complete (time attuned there) | 5-8 h | 4.7-11.8 h; first three realms 7-12 h, last three 4.7-8 h |
| Prisms at a realm Sigil | ~60 | 57-61 (97-106 in the last realm, Essence perks owned) |
| All six Sigils | 40-50 h | 41.6 / 50.9 / 50.8 h (mean 47.8) |
| Atlas (all 720) | - | same as six Sigils |
| Essence, first cycle | 2-3 | 2 |
| Attune unlocks | 6-8 h | 0.7-1.0 h (x2 boosters; unchanged, not tuned) |
| First Refine in a realm | 15-30 min | 3-6 min (unchanged miss) |
| Depth per realm run | flat | 380-410 -> 640-650 (boosters earned inside a realm still count) |

## Offline progress, save/load and versioning
Offline. On load, elapsed = now minus lastSeen, clamped to the offline cap (8 h base, up to 24 h with Long Shift). Dust earned = elapsed x income at the moment of leaving x offline rate (50% base, up to 100% with Night Crew or the Hourglass Shard relic). Income is sampled at save time, not recomputed, so a player cannot buy upgrades, close, and reopen for a retroactive gain. Offline packs are only opened if Auto-Opener Mk II is owned, and the results are shown as a sorted grid in the welcome-back modal, which also shows the Dust earned, time away and a Collect button. The modal is the only place offline earnings land, so the moment is a small reward in itself.
Tick model. The engine runs a fixed 100 ms tick driven by requestAnimationFrame with accumulator catch-up, and a 1 s fallback timer when the tab is hidden so the Dust counter is correct on return. Catch-up is capped at 60 s per frame; longer gaps go through the offline path.
Save. State is one JSON object, serialised to localStorage under one key every 10 s, on visibilitychange to hidden, and on every pack open or purchase. Writes are debounced to one per second. The save holds a schemaVersion, lastSeen timestamp, the RNG seed and counter, all currencies, the collection as a map of gemId to stars, the three trees as level maps, Prism perks, pity counters, achievements, settings and statistics.
Migrations. Each schemaVersion bump ships a migrate(from) function. Migrations run in order on load before the state is validated. A save that fails validation after migration is kept under a backup key and the player is told, instead of being silently reset.
Export and import. Settings offers Export (base64 of the JSON, copied to clipboard and downloadable as a .txt) and Import (paste, validated, confirmed with a diff of play time and gem count before overwriting). Hard Reset requires typing RESET.
Cheating. None of this is protected and that is fine for a single-player idle game. The save is not obfuscated. A visible "edited save" flag is not worth building.
Determinism. Pack contents are rolled with a seeded PRNG (xoshiro128**) whose state is saved, so a refresh mid-animation cannot reroll a bad pack, and the headless simulator reproduces runs exactly.
## Tech stack and architecture
Decision: TypeScript, Vite, Preact with signals, DOM and CSS for cards, one canvas for particles, localStorage, deployed as static files to GitHub Pages. Alternatives considered and rejected: Phaser or PixiJS (a full canvas renderer buys nothing for a card-and-panel game and makes text, layout and accessibility harder), React (Preact is 4 KB with the same model and signals give fine-grained updates for a counter that changes 10 times a second), a backend (no cloud saves or leaderboards are planned, and adding them later is additive).
Repository: one repo, facet-idle, with a src folder split into four packages that do not import each other except as drawn below, enforced by an ESLint import rule so parallel threads cannot create cycles.
Package
Owns
Depends on
Tests
content
Gem catalog, pack tables, upgrade definitions, relic effects, all as typed JSON plus schema validation
nothing
Schema test, uniqueness test
engine
GameState type, tick(dt), every action (buyPack, openPack, buyUpgrade, refine, collectOffline), RNG, event bus, headless simulator
content
Vitest, 90% line coverage target
persistence
serialize, deserialize, migrations, localStorage adapter, export/import
engine
Round-trip and migration tests
ui
Preact app, screens (Mine, Packs, Collection, Upgrades, Refine, Settings), pack opening state machine, HUD, particles canvas, audio module
engine, persistence, content
Playwright smoke test per screen
Contract that unblocks parallel work: the engine exposes a single store with state as a readonly signal, a list of typed actions, and an events emitter with the event names listed under sound hooks. The UI never mutates state directly. Thread 0 (scaffold) writes the GameState type and the action signatures as stubs that throw, so UI threads can build against them before the economy exists.
Other decisions:
- Numbers are plain doubles with a formatter; no big-number library until content needs it.
- Styling is plain CSS with custom properties per rarity and tier. No Tailwind, no CSS-in-JS.
- Art is procedural SVG: 8 cut silhouettes x colour pairs x facet patterns, rendered inline so they tint, glow and animate with CSS. One pack illustration per tier as SVG.
- Audio is the Web Audio API with short OGG and MP3 clips, loaded lazily on first interaction.
- CI: GitHub Actions runs typecheck, lint, Vitest and the Playwright smoke test on every PR, and deploys main to Pages.
- Dev tooling: a ?debug query param shows a panel with time warp (x10, x100), grant currency, force rarity and reset, so every thread can test its slice without playing an hour.
## Milestones and work packages
Three phases. Phase 0 is one thread and must merge first because every other package builds against its types. Phase 1 is eight packages with no dependencies on each other beyond the Phase 0 contract, so they run as eight parallel threads, each on its own branch and PR. Phase 2 is one thread that wires everything together and balances.
Phase 1 packages share only the Phase 0 contract, so their PRs can merge in any order.
Package
Thread deliverable
Depends on
Done when
WP0 Scaffold
Repo facet-idle, Vite + TypeScript + Preact, ESLint with import boundaries, Vitest, Playwright, GitHub Actions CI and Pages deploy, GameState type, action signatures as stubs, event names, content JSON schema, debug panel shell
nothing
CI green on main, stubs typecheck, a blank app deploys
WP1 Content
132-entry gem catalog with names, families, rarities, cuts, colours, flavour; pack tables; upgrade and Prism perk definitions; relic effect ids; validation tests
WP0
Schema test passes, no duplicate ids, every family has 6/5/4/3/1/1
WP2 Economy engine
tick, mines, taps, buyPack, openPack with weights, guarantees, luck and pity, shatter, trees, Refine and Prism maths, event emission, headless simulator CLI
WP0, WP1 schema
Unit tests on every action, simulator reproduces a seeded run
WP3 Pack opening UI
Reveal state machine, pack component, card flip, rarity treatments, particle canvas, bulk open grid, summary bar, skip and reduced motion
WP0 stubs
Runs against mocked openPack results in the debug panel
WP4 Collection screen
Family grid, silhouettes, stars, new badges, tooltips, set bonus panel, collection score header
WP0 stubs
Renders a full and an empty collection from fixtures
WP5 App shell
Navigation, HUD with formatted currencies, Mine screen with tap, Upgrades screen for three trees, Refine screen with confirm, Settings
WP0 stubs
Every screen reachable, actions dispatch to the store
WP6 Persistence and offline
serialize, deserialize, migrations, localStorage adapter, export and import, offline calculation, welcome-back modal
WP0 types
Round-trip test, migration test, offline maths test
WP7 Art
SVG gem generator (8 cuts, facets, colour pairs), 5 pack illustrations, rarity and tier CSS tokens, card component styling
WP0
A storybook-style gallery page shows all 132 gems and 5 packs
WP8 Audio
Web Audio module, lazy loading, event-to-clip mapping, synthesized placeholder clips for every event, mute and sliders
WP0 event names
Every event plays a sound in the debug panel
WP9 Integration and balance
Wire real engine into UI, replace fixtures, run simulator against the pacing table and tune, bug bash, first public deploy
all of Phase 1
Pacing table within 25% of targets, no console errors, deployed
Suggested order of thread creation: WP0 first and alone. When its PR merges, start WP1 through WP8 at once. Start WP9 when at least WP1, WP2, WP3 and WP5 have merged; it can absorb the rest as they land.
After Phase 2, the obvious follow-ups, each a thread of its own: achievements and statistics screen, a second gem catalog, cloud save via an optional account, and mobile layout polish.

### Turrets tree (2026-12-09)
The Mining tree became the Turrets tree (save id still `mining`). Turret Dust = turrets x seam multiplier x fire-rate multiplier x bolts per shot x (1 + crit chance x (crit multiplier - 1)) x collection multiplier. The engine exposes `derived.turretFire` (shots/s per turret, bolts, crit chance and multiplier, Overcharge state); the Mine screen draws shots at that rate (clamped to one shot per 0.3 s). Shards buy every node; Dust buys turrets and seams.

Re-measured (3 seeds): income at 2 / 10 / 25 / 45 / 60 min 2 / 114 / 3,604 / 43,236 / 781,736; Refine 1 / 2 / 3 / 5 / 8 / 12 at 0.99 / 1.51 / 1.86 / 2.63 / 8.21 / 18.07 h; Prisms 1 / 3 / 5 / 13 / 35 / 66. Refines 1 to 2 now hit the table; the 60-minute income spike (+161%) comes from Royal duplicate Shards buying the new nodes at once.


### Turret expansion balance (T10, 2026-12-10)
Plan: https://claude.ai/artifact/W9ytir9Twm2mVm8sZk3TGM. The balance player now sockets its best gems (best gem per family, families ranked by points x a weight: Storm, Verdant, Lumen, Umbra, then Ember and Tide, which the sim barely uses), buys Armory Marks for its ring types cheapest-first alongside tree nodes, and turns Auto-Volley off to fire banked charges during boss fights. `npm run balance -- --no-turret` is the old player.

Tuning (levers in the plan's order):

| Lever | Plan | Now | Why |
| --- | --- | --- | --- |
| Mark costs II / III / IV / V | 400 / 4k / 40k / 400k | 1,000 / 10k / 100k / 1M | Marks II-IV came too early and pulled late Refines forward |
| Mark step (share of Mark I numbers) | 25% | 20%, Resonator 15% | A Mark V ring was 3.7x the lode damage of Mark I; now 2.9x |
| Storm / Lumen / Umbra per point | 3% / 5% / 0.5 s | 2% / 3.5% / 0.25 s | Three Radiant sockets were up to 5.7 depths at a boss wall (two banked Volleys + a longer timer); now at most 3.9 |
| Socket 1 / 3 unlock (depth record) | 20 / 100 | 30 / 130 | Socket 1 in run 1 and socket 3 by hour 3 pulled Refines 2-8 forward |
| First-socket Family pack | best tier | one tier under best | Six best-tier packs pulled Refines 2 and 3 forward ~8% |

Boss HP is not a pacing lever with this player: harder bosses stall more runs, and a stalled run refines, so Refines came earlier.

Guardrails (first hour on 10 seeds x 3 h; late rows on 8 seeds x 11 h; "main" is the old player on the same seeds):

| Metric | Bound | Main | Now |
| --- | --- | --- | --- |
| First Refine | 0.9-1.1 h | 1.02 h | 1.03 h |
| Opens in the first hour | 55-65 | 58 | 57 |
| Free share of opens | 25-35% | 24% | 29% |
| Depth at first Refine | 55-65 | 62 | 62 |
| Income at 60 min | 225k-375k | 221k | 215k |
| Refines 2 / 3 | within 15% of main | 1.80 / 2.35 h | 1.67 / 2.18 h (-7% / -7%) |
| Refine 8 | no earlier than main | 6.39 h | 5.78 h (-10%) |
| Refine 12 | no earlier than main | ~10.0 h | ~9.9 h |
| Mark V ring vs Mark I | at most 3x | - | 2.9x (unit test) |
| Three 24-point sockets | at most 4 depths | - | 3.9 at a boss, 2.2 on lodes (unit test) |
| Hand-fired Volleys alone | first Refine at most 10% sooner | 1.02 h | 1.02 h |
| Armory pacing | II in run 2, five IIIs ~8 h, V after 12 h | - | II in run 2-3, five IIIs at 4.4-8.5 h, no V in 26 h |

Misses: Refine 8 lands ~10% earlier than main (seed spread is about 1 h either way, but the direction held on every lever tried). 60-minute income is under the 225k floor, as it already was on main with 10 seeds (the plan's 315k was a 3-seed figure). Hand-fired Volleys alone take Refine 8 about 5% earlier; that timing edge is the point of the feature, so it was left in. Next lever if the Refine 8 gap matters: socket 2's Refine-count unlock, or Mark II/III costs.

Performance: 300 turrets, a Mark V ring and a Volley salvo at 4x CPU throttle in headless Chromium: 236 frames, median 16.7 ms, none over 50 ms. No real-device check was possible from the build container; CI Playwright is the proxy.
