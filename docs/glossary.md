# Glossary

One name per thing. Player-facing text uses the words in the first column. `src/content/names.test.ts`
fails the build when two content items share a name or when a system word is used by another system.

## Currencies

| Word   | Meaning                                               |
| ------ | ----------------------------------------------------- |
| Dust   | Income. Buys turrets and packs.                       |
| Shards | From duplicates. Buy the four Shard trees and crafts. |
| Keys   | Earned only. Buy Relic packs and rerolls.             |
| Prisms | From Refine. Buy permanent Prism perks.               |

## Mine

| Word       | Meaning                                                                                                  | In code                     |
| ---------- | -------------------------------------------------------------------------------------------------------- | --------------------------- |
| Mine       | The first tab.                                                                                           | screen `mine`               |
| turret     | Bought with Dust; fires at the lode.                                                                     | `run.mines`, tree `mining`  |
| Seam       | Every 5 turrets bought multiplies turret output.                                                         | `seamStep`, `seamMult`      |
| lode       | The breakable gem in the Mine. Never "the gem".                                                          | `run.lode`                  |
| depth      | Lodes broken in a row this run, plus one.                                                                | `lode.depth`                |
| trait      | Plain, Rich, Shardbearing, Brittle, Armored, Geode.                                                      | `LodeTraitDef`              |
| boss       | The lode at every 10th depth, on a 30 s timer.                                                           | `lode.boss`                 |
| layer      | 10 depths that belong to one family, in family order. The boss at its end drops one pack of that family. | `layerFamily(depth)`        |
| weak point | The tap target during a boss fight. Never "glint".                                                       | `weakPointLeftS`            |
| hardpoint  | One of 6 ring slots that hold a special turret. Slot i opens at run depth 50 x i.                        | `emplacements`              |
| ult        | A hardpoint's charged special move, fired by the player (Bullet Storm, Piercer...).                      | `fireUlt`, `battery.ult*`   |
| Overcharge | The 60 s fire-rate burst upgrade.                                                                        | `rich-veins`, `Mods.volley` |
| Glint      | The tap event with a prize: Frenzy, Strike or a pack.                                                    | `glint`                     |
| Colossus   | The multi-day boss. The word is used for nothing else.                                                   | `colossus`                  |
| Volley     | Overcharge as a charge: fire by hand, bank 2, or auto.                                                   | `run.volley`, `volley.*`    |
| socket     | One of 3 battery slots that hold an owned gem.                                                           | `sockets`, `setSocket`      |
| element    | What a socketed gem's family does (Scorch, Arc...).                                                      | `focusElements`             |
| Armory     | Permanent Marks I to V per hardpoint type.                                                               | `armory`, `buyMark`         |
| Mark       | One Armory level of a hardpoint type.                                                                    | `armory.marks`              |
| chevron    | Veterancy rank a hardpoint earns this run from lodes broken there; each adds ring damage.                | `battery.vetLodes`          |

## Packs

| Word             | Meaning                                                                                                                                                | In code                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| tier             | Rough, Polished, Brilliant, Royal, Relic.                                                                                                              | `PackTier`                        |
| Seal             | Heavy, Gilded, Family, Twin, Pristine.                                                                                                                 | `SealId` (`prismatic` = Pristine) |
| pack supply      | Packs ready to buy at the normal price: one more every 60 s, up to 5. Buying past it costs far more. Repeat bosses and Geodes drop their pack from it. | `packSupply`, `run.packHeat`      |
| Jeweler's Choice | Pick 1 of 3 gems.                                                                                                                                      | `choices`                         |
| Return Haul      | Packs waiting after time away.                                                                                                                         | `haul`                            |

## Collection

| Word             | Meaning                                                                                                                               | In code                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| gem              | A collectible. 120 family gems and 13 relics.                                                                                         | `GemDef`                            |
| family           | Ember, Tide, Verdant, Storm, Umbra, Lumen.                                                                                            | `Family`                            |
| star             | A duplicate adds one, up to 5.                                                                                                        | `stars`                             |
| spare duplicate  | A duplicate past 5 stars. Never "polish".                                                                                             | `overflow`                          |
| Radiant          | A 5-star gem pushed further with spare duplicates. Counts as a 6th star for score and mastery.                                        | `radiant`                           |
| Lustre           | The uncapped level of a Radiant gem: every duplicate after Radiant adds one. Each level adds lode damage in the gem's family layers.  | `lustreLevel`, `Mods.damage.lustre` |
| mastery          | How complete a family is (gems owned, stars, Radiant), 0 to 100%. Lode damage in that family's layers.                                | `familyMastery`                     |
| set              | A group of gems with a bonus.                                                                                                         | `SetBonusDef`                       |
| booster          | Permanent bonus formed from 5 booster fragments: rolls a rarity (Rare, Epic, Legendary, Mythic), deals 3 effects, the player keeps 1. | `state.boosters`                    |
| booster fragment | Paid by completed sets (1 to 10 by size) and rare drops (Relic and Elemental packs, first depth-50 boss wins, every Colossus).        | `dropFragments`, `SET_FRAGMENTS`    |
| Workshop         | Where gems are crafted and made Radiant; also the Shard tree that upgrades it.                                                        | tree `refinery`                     |
| Breaker          | The Shard tree for lode play: boss timer, boss damage, finishers, lode cores.                                                         | tree `breaker`                      |
| Milestones       | The reward step every 10 unique gems.                                                                                                 | `milestonesClaimed`                 |

## Progress

| Word       | Meaning                                    | In code        |
| ---------- | ------------------------------------------ | -------------- |
| Refine     | The prestige reset. Used for nothing else. | `refine`       |
| Trophy     | A lifetime goal in a track of 5.           | `achievements` |
| Renown     | +1% Dust per claimed trophy.               | `renown`       |
| Commission | One of 3 daily jobs.                       | `commissions`  |

## Elemental Realms (schema 5; 120 gems per realm since schema 8, R0)

| Word                                      | Meaning                                                                                                                   | In code                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Attune                                    | The second prestige: pick a realm; resets the run, Prisms and Prism perks. Collection stays.                              | `attune`, `realm.attunes`          |
| realm                                     | One of six elements you Attune into: Fire, Water, Ice, Nature, Sand, Metal. Each has six families of 20 gems (120).       | `RealmId`, `REALMS`                |
| Essence                                   | The Attune currency; buys Essence perks. Never resets.                                                                    | `realm.essence`                    |
| Sigil                                     | Earned by a realm's Treasury; keeps that realm's rule on at 25% everywhere.                                               | `realm.sigils`                     |
| rule                                      | A realm's Mine rule: Burn, Flow, Freeze, Growth, Erosion, Temper.                                                         | `REALM_RULES`                      |
| Seed                                      | Growth (Nature) pickup that ripens and pays when collected.                                                               | `realm.seeds`, `seedsCollected`    |
| Elemental pack                            | The realm's pack tier, unlocked by its realm boss.                                                                        | tier `elemental`                   |
| Spectrum                                  | A realm's set of one Mythic from each of its six families ("Fire Spectrum").                                              | set condition `realmSpectrum`      |
| Treasury                                  | A realm's set of all 120 of its gems ("Fire Treasury"). Pays the realm's Sigil.                                           | set condition `realmTreasury`      |
| Concord                                   | The set of every realm Spectrum (one Mythic of each elemental family).                                                    | set condition `concord`            |
| Atlas                                     | The set of all 720 elemental gems.                                                                                        | set condition `atlas`              |
| Droplet, Spire, Ingot                     | Cuts added for elemental gems.                                                                                            | `CUTS`                             |
| Kindle, Surge, Chill, Thorn, Grit, Anneal | Socket elements of Fire, Water, Ice, Nature, Sand, Metal; shared by the realm's six families, each boosts its realm rule. | `focusElements`, `focusElementFor` |
| realm lode                                | A lode in a realm layer of the Mine (Commissions count them).                                                             | `breakRealmLodes`                  |

Realm families (`REALM_FAMILIES`, `FAMILY_NAMES`). Each column pairs with the surface family above it; bold kept its first-build id.

| Realm  | Ember     | Tide        | Verdant    | Storm      | Umbra      | Lumen      |
| ------ | --------- | ----------- | ---------- | ---------- | ---------- | ---------- |
| Fire   | **Blaze** | Steam       | Charwood   | Firebolt   | Smokeglass | Sunfire    |
| Water  | Geyser    | **Torrent** | Lagoon     | Waterspout | Fathom     | Wavelight  |
| Ice    | Thaw      | Snowdrift   | Permafrost | Hail       | Polarnight | **Rime**   |
| Nature | Briar     | Marsh       | **Bloom**  | Windseed   | Spore      | Lightbloom |
| Sand   | Scree     | Delta       | Thistle    | Gust       | **Mirage** | Sunsand    |
| Metal  | Slag      | Mercury     | Patina     | **Alloy**  | Iron       | Gilt       |

Taken, do not reuse: Frost, Glacier (gem names), Crown (gems, relic), Dune, Desert (trophies), Forge (gem), Deep Star (too close to Deep Start), Vault, Hoard, Reliquary (trophies), Sunpetal (gem).

## Renamed on 2026-12-10 (ids unchanged)

| Old name                         | New name            | Id                          |
| -------------------------------- | ------------------- | --------------------------- |
| Refinery (Shard tree)            | Workshop            | tree `refinery`             |
| Star Polish (upgrade)            | Master Grinder      | `star-polish`               |
| Prismatic (seal)                 | Pristine            | `prismatic`                 |
| Overclock (relic effect)         | Quick Gears         | `auto-opener-half-interval` |
| Pack Echo (relic effect)         | Twin Packs          | `every-tenth-pack-doubles`  |
| Crucible (relic effect)          | Mythic Fusion       | `fusion-to-mythic`          |
| Twin Prism (relic)               | Twin Stone          | `relic-twin-prism`          |
| Philosopher's Geode (relic)      | Philosopher's Stone | `relic-philosophers-geode`  |
| Hourglass Shard (relic)          | Hourglass Sand      | `relic-hourglass-shard`     |
| Radiant Heart (gem)              | Daybreak Heart      | `lumen-radiant-heart`       |
| Prism Fluorite (gem)             | Banded Fluorite     | `storm-prism-fluorite`      |
| Nightmare Shard (gem)            | Nightmare Splinter  | `umbra-nightmare-shard`     |
| Royal Lapis (gem)                | Regal Lapis         | `tide-royal-lapis`          |
| Polished (trophy)                | Five Stars          | `five-star`                 |
| Radiant Shelf (trophy)           | Top Shelf           | `five-star-60`              |
| Flawless (trophy)                | Full Shine          | `five-star-120`             |
| Colossus Bane (trophy)           | Boss Bane           | `bosses-100`                |
| Deep Seam (trophy)               | Deep Rock           | `depth-50`                  |
| Giant Killer (Commission)        | Boss Hunt           | `boss-1`                    |
| Glint Hunter (Commission)        | Glint Chase         | `glint-4`                   |
| Seal Breaker (Commission)        | Wax Work            | `sealed-2`                  |
| glint (boss tap target)          | weak point          | UI text                     |
| polish (duplicates past 5 stars) | spare               | UI text                     |
| the gem, boss gem (in the Mine)  | lode, boss          | UI text                     |

## Booster effects (schema 9)

One name each, used for nothing else (`BOOSTER_EFFECTS` in `src/content/boosters.ts`): Overdrive (turret output),
Windfall (Dust only), Critical Mass, Titan Breaker (boss and Colossus damage), Supercharger (Overcharge charge rate),
Haggler (Dust pack prices), Lucky Star (luck), Deep Pockets (+gems per pack, Legendary and up), Collector's Eye
(gems you lack), Shatterstorm (Shards from duplicates), Bright Lens (Prisms), Keymaster (Keys), Night Owl
(time away), Running Start (turrets at run start). The forge is the overlay where a booster forms.
