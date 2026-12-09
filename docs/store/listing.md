# Store listing text (draft)

Character counts are checked against each store's limit. Replace "Facet" everywhere if the
name changes; the App Store name must be unique across the store, so check availability when
creating the app record (fallback: "Facet: Gem Packs").

## Shared facts (keep both listings consistent with these)

- Idle game. Mines produce Dust while you play and while you are away (offline earnings).
- Dust buys gem packs in 5 tiers. Packs open with a card-by-card reveal; rarer gems get bigger effects.
- 132 collectibles: 120 gems in 6 families (Ember, Tide, Verdant, Storm, Umbra, Lumen) plus 12 relics.
- Every gem adds permanent income. Duplicates add stars and shatter into Shards for upgrades.
- Refine (prestige) resets the run for Prisms and permanent perks; the collection is kept.
- No real-money purchases, no ads, no account, no internet needed, no data collected.

## Apple App Store

| Field                    | Limit | Text                                                                                      |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------- |
| Name                     | 30    | Facet                                                                                     |
| Subtitle                 | 30    | Idle gem pack opener (20)                                                                 |
| Category                 | -     | Primary: Games > Simulation. Secondary: Games > Casual                                    |
| Keywords                 | 100   | idle,incremental,gems,crystals,collect,packs,clicker,offline,prestige,collection,tap (84) |
| Support URL              | -     | https://github.com/comatt11/facet-idle/issues                                             |
| Marketing URL (optional) | -     | https://comatt11.github.io/facet-idle/                                                    |
| Privacy Policy URL       | -     | https://comatt11.github.io/facet-idle/privacy.html                                        |

Promotional text (170 max, editable without a review; 120 chars):

> Crack open gem packs, chase the Mythic, and watch your collection multiply your income. No ads, no purchases.

Description (4000 max):

> Facet is an idle game about opening packs of gems.
>
> Your turrets blast Dust out of the gem every second, even while you are away. Spend it on packs, then open
> them one card at a time: Common, Uncommon, Rare, Epic, Legendary, and the rare Mythic that
> shakes the screen.
>
> Every gem you find joins a permanent collection, and every gem in it adds to your income.
> Find a duplicate and it gains a star and shatters into Shards, which buy upgrades for your
> turrets, your packs and your refinery.
>
> COLLECT
> • 120 gems across six families: Ember, Tide, Verdant, Storm, Umbra and Lumen
> • 12 relics that bend the rules, from offline earnings at full rate to duplicated packs
> • Stars for duplicates and set bonuses for completed families
>
> OPEN
> • Five pack tiers, from Rough to Relic
> • A reveal built for one thumb: tap to open, hold for the long tell, swipe up to open ten
> • Haptics and sound tuned to every rarity
>
> GROW
> • Three upgrade trees fed by Shards
> • Refine to trade your run for Prisms and permanent perks; your collection always stays
> • Offline earnings, so the next pack is waiting when you come back
>
> FAIR BY DESIGN
> • No ads. No in-app purchases. Nothing to buy, ever.
> • No account and no internet connection needed.
> • No data collected. Your save stays on your device, with export and import in Settings.

What's New (first release): "First release."

## Google Play

| Field             | Limit | Text                                                                       |
| ----------------- | ----- | -------------------------------------------------------------------------- |
| App name          | 30    | Facet: Idle Gem Packs (21)                                                 |
| Short description | 80    | Open gem packs, grow a collection, and let your turrets mine. No ads. (69) |
| Category          | -     | Game > Simulation (alternative: Game > Casual)                             |
| Tags              | 5     | Idle, Collectible, Casual, Single player, Offline                          |
| Contact email     | -     | Dallas's developer contact email (required, shown publicly)                |
| Website           | -     | https://comatt11.github.io/facet-idle/                                     |
| Privacy policy    | -     | https://comatt11.github.io/facet-idle/privacy.html                         |
| Ads               | -     | No, my app does not contain ads                                            |
| In-app purchases  | -     | None                                                                       |

Full description (4000 max): reuse the App Store description above unchanged.

Graphics (generated, in [assets/](assets/)):

- Hi-res icon 512x512: `play-icon-512.png`
- Feature graphic 1024x500: `play-feature-graphic-1024x500.png`
- Phone screenshots: [screenshots/android/](screenshots/android/)

## Age rating answers

Expected result: Apple 4+, Google Play (IARC) Everyone / PEGI 3.

- Violence, sexual content, profanity, horror, drugs, alcohol, tobacco: None.
- Gambling / simulated gambling: None. Packs are bought only with Dust earned in play. There is
  no wager, no casino game and nothing of real-world value.
- Random items bought with real money (loot boxes): No. Nothing is sold for real money.
- In-app purchases: No. Ads: No. User-generated content, chat, user interaction: No.
- Shares location / personal info: No. Unrestricted web access: No.
- Made for kids: No (general audience). Do not opt into Apple's Kids category or Google's
  Designed for Families programme; both add review requirements with no benefit here.
