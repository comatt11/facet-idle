/**
 * Storybook-style gallery for WP7 art. Served at /gallery.html. Not part of
 * the game bundle; it has its own Vite entry.
 */
import { useSignal } from '@preact/signals';
import type { GemDef, Rarity } from '@facet/content';
import { CUTS, PACK_TIERS, RARITIES, REALMS, SURFACE_FAMILIES } from '@facet/content';
import { REALM_EMBLEM } from '../realm-emblem';
import { Gem } from '../Gem';
import { GemCard } from '../GemCard';
import { Pack, REALM_PACK_ART } from '../Pack';
import { FIXTURE_ELEMENTAL_GEMS, FIXTURE_GEMS, fixtureElementColors } from '../fixtures';

/** One emblem family per realm (the realm looks). */
const FIRST_BUILD = REALMS.map((r) => REALM_EMBLEM[r]);

const ELEMENTAL_CUTS = ['droplet', 'spire', 'ingot'] as const;

const DEMO: readonly [string, string] = ['hsl(205 88% 42%)', 'hsl(190 100% 72%)'];

function gemsOf(pred: (g: GemDef) => boolean): GemDef[] {
  return FIXTURE_GEMS.filter(pred);
}

export function Gallery() {
  const silhouettes = useSignal(false);
  const relics = gemsOf((g) => g.family === null);
  return (
    <div class="gallery" data-testid="gallery">
      <h1>Facet art gallery</h1>
      <p>
        {FIXTURE_GEMS.length} gems ({FIXTURE_GEMS.length - relics.length} + {relics.length} relics),{' '}
        {PACK_TIERS.length} packs. Fixture catalog until WP1 lands.
      </p>

      <h2>Cuts</h2>
      <div class="gallery__row">
        {CUTS.map((cut) => (
          <div key={cut}>
            <Gem cut={cut} colors={DEMO} size={72} class="gem-idle" />
            <div class="gallery__label">{cut}</div>
          </div>
        ))}
      </div>

      <h2>Radiant</h2>
      <div class="gallery__row" data-testid="gallery-radiant">
        {CUTS.map((cut) => (
          <div key={cut}>
            <Gem cut={cut} colors={DEMO} size={72} radiant class="gem-idle" />
            <div class="gallery__label">{cut}</div>
          </div>
        ))}
      </div>

      <h2>Rarity treatment</h2>
      <div class="gallery__row">
        {RARITIES.map((r) => (
          <GemCard key={r} gem={demoGem(r)} stars={RARITIES.indexOf(r)} size="sm" />
        ))}
      </div>
      <h3>Reveal size with NEW and stars</h3>
      <div class="gallery__row">
        <GemCard gem={demoGem('legendary')} size="lg" isNew />
        <GemCard gem={demoGem('mythic')} size="lg" stars={5} />
      </div>
      <h3>Rarity tokens</h3>
      <div class="gallery__swatches">
        {RARITIES.map((r) => (
          <div key={r} class="gallery__swatch" style={{ background: `var(--rarity-${r})` }}>
            {r}
          </div>
        ))}
      </div>

      <h2>Packs</h2>
      <div class="gallery__packs" data-testid="packs">
        {PACK_TIERS.map((t) => (
          <div key={t} class="gallery__pack">
            <div class={`pack-frame pack-frame--${t}`}>
              <Pack tier={t} width={60} />
            </div>
            <span>{t}</span>
          </div>
        ))}
      </div>
      <h3>Pack at reveal size</h3>
      <div class="gallery__row">
        <div class="pack-frame pack-frame--royal">
          <Pack tier="royal" width={150} class="pack-sway" />
        </div>
        <div class="pack-frame pack-frame--relic">
          <Pack tier="relic" width={150} />
        </div>
      </div>
      <h3>Tier tokens</h3>
      <div class="gallery__swatches" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
        {PACK_TIERS.map((t) => (
          <div key={t} class="gallery__swatch" style={{ background: `var(--tier-${t})` }}>
            {t}
          </div>
        ))}
      </div>

      <h2>Catalog</h2>
      <div class="gallery__toggle">
        <button class="btn" onClick={() => (silhouettes.value = !silhouettes.value)}>
          {silhouettes.value ? 'Show owned' : 'Show silhouettes'}
        </button>
      </div>
      {SURFACE_FAMILIES.map((f) => (
        <section key={f} data-testid={`family-${f}`}>
          <h3>{f}</h3>
          <div class="gallery__grid">
            {gemsOf((g) => g.family === f).map((g) => (
              <GemCard key={g.id} gem={g} size="sm" silhouette={silhouettes.value} />
            ))}
          </div>
        </section>
      ))}
      <section data-testid="family-relic">
        <h3>relics</h3>
        <div class="gallery__grid">
          {relics.map((g) => (
            <GemCard key={g.id} gem={g} size="sm" silhouette={silhouettes.value} />
          ))}
        </div>
      </section>

      <h2>Elemental</h2>
      <p>
        {FIXTURE_ELEMENTAL_GEMS.length} elemental gems (fixture names and cuts until E1), 6 element
        layers, {REALMS.length + 1} Elemental packs.
      </p>
      <h3>Element layers on their realm emblem cut</h3>
      <div class="gallery__row" data-testid="gallery-elements">
        {REALMS.map((realm) => {
          const el = REALM_EMBLEM[realm];
          return (
            <div key={realm}>
              <Gem
                cut={REALM_PACK_ART[realm].emblem}
                colors={fixtureElementColors(el, 'legendary', 0)}
                rarity="legendary"
                element={el}
                size={96}
                class="gem-idle"
              />
              <div class="gallery__label">{el}</div>
            </div>
          );
        })}
      </div>
      <h3>Elemental cuts x elements</h3>
      {ELEMENTAL_CUTS.map((cut) => (
        <div key={cut} class="gallery__row">
          {FIRST_BUILD.map((el) => (
            <div key={el}>
              <Gem
                cut={cut}
                colors={fixtureElementColors(el, 'epic', 1)}
                rarity="epic"
                element={el}
                size={60}
                class="gem-idle"
              />
              <div class="gallery__label">{cut}</div>
            </div>
          ))}
        </div>
      ))}
      <h3>Elemental packs</h3>
      <div class="gallery__packs" data-testid="realm-packs">
        <div class="gallery__pack">
          <div class="pack-frame pack-frame--elemental">
            <Pack tier="elemental" width={60} />
          </div>
          <span>neutral</span>
        </div>
        {REALMS.map((realm) => (
          <div key={realm} class="gallery__pack">
            <div class="pack-frame pack-frame--elemental">
              <Pack tier="elemental" realm={realm} width={60} />
            </div>
            <span>{realm}</span>
          </div>
        ))}
      </div>
      <h3>Elemental pack at reveal size</h3>
      <div class="gallery__row">
        <div class="pack-frame pack-frame--elemental">
          <Pack tier="elemental" realm="fire" width={150} class="pack-sway" />
        </div>
        <div class="pack-frame pack-frame--elemental">
          <Pack tier="elemental" realm="ice" width={150} />
        </div>
      </div>
      <h3>Reveal size</h3>
      <div class="gallery__row">
        {FIRST_BUILD.slice(0, 2).map((el) => (
          <GemCard
            key={el}
            gem={FIXTURE_ELEMENTAL_GEMS.find((g) => g.family === el && g.rarity === 'mythic')!}
            size="lg"
            isNew
          />
        ))}
      </div>
      {FIRST_BUILD.map((f) => (
        <section key={f} data-testid={`element-${f}`}>
          <h3>{f}</h3>
          <div class="gallery__grid">
            {FIXTURE_ELEMENTAL_GEMS.filter((g) => g.family === f).map((g) => (
              <GemCard key={g.id} gem={g} size="sm" silhouette={silhouettes.value} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function demoGem(rarity: Rarity): GemDef {
  const idx = RARITIES.indexOf(rarity);
  return {
    id: `demo-${rarity}`,
    name: rarity[0]!.toUpperCase() + rarity.slice(1),
    family: 'tide',
    rarity,
    cut: CUTS[idx]!,
    colors: DEMO,
    flavor: '',
  };
}
