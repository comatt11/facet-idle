/**
 * Workshop (X5): the late-game bench. Radiant charge for every 5-star gem
 * (ready first), the wishlist pin, and every missing gem to craft. Tapping a
 * gem opens the shared gem sheet, which plays the craft and Radiant moments.
 */
import { useState } from 'preact/hooks';
import type { GemDef, GemId } from '@facet/content';
import { RARITIES } from '@facet/content';
import type { RadiantView } from '@facet/engine';
import { formatNumber, radiantBonus, radiantView } from '@facet/engine';
import { GemDetailSheet } from '../collection/GemDetailSheet';
import { GemGlyph } from '../collection/GemGlyph';
import { formatPercent } from '../collection/collection-math';
import { Panel } from '../components/Panel';
import { useRadiantCostMult, useStarCap, useStore } from '../store-context';
import type { GemEffect } from './GemFx';
import { GemFx } from './GemFx';
import { useGemActions } from './useGemActions';
import '../collection/collection.css';
import './workshop.css';

/** Charging rows shown before "Show all". */
const CHARGING_PREVIEW = 8;

export function WorkshopScreen() {
  const store = useStore();
  const actions = useGemActions();
  const starCap = useStarCap();
  const collection = store.state.value.collection;
  const [selected, setSelected] = useState<GemId | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [effects, setEffects] = useState<Record<GemId, GemEffect>>({});
  /** Made Radiant on this visit: they keep their row so the moment plays in place. */
  const [justMade, setJustMade] = useState<ReadonlySet<GemId>>(new Set());

  const family = store.content.gems.filter((g) => g.family !== null);
  const costMult = useRadiantCostMult();
  const views = family.map((g) => ({
    gem: g,
    v: radiantView(g, collection[g.id], starCap, costMult),
  }));
  const ready = views.filter(
    (x) => x.v.status === 'ready' || (x.v.status === 'radiant' && justMade.has(x.gem.id)),
  );
  const charging = views
    .filter((x) => x.v.status === 'charging')
    .sort((a, b) => b.v.have / b.v.cost - a.v.have / a.v.cost);
  const done = views.filter((x) => x.v.status === 'radiant');
  const doneGrid = done.filter((x) => !justMade.has(x.gem.id));
  const missing = family
    .filter((g) => !collection[g.id])
    .sort((a, b) => actions.craftCost(a) - actions.craftCost(b));
  const pinned = actions.wishlist ? family.find((g) => g.id === actions.wishlist) : undefined;
  const sel = selected ? store.content.gems.find((g) => g.id === selected) : undefined;

  const makeRadiant = (gem: GemDef) => {
    if (!actions.makeRadiant(gem)) return;
    setJustMade((m) => new Set([...m, gem.id]));
    setEffects((e) => ({ ...e, [gem.id]: { kind: 'radiant', n: (e[gem.id]?.n ?? 0) + 1 } }));
  };

  const row = ({ gem, v }: { gem: GemDef; v: RadiantView }) => (
    <div
      key={gem.id}
      class="workshop__row"
      data-rarity={gem.rarity}
      data-testid={`radiant-row-${gem.id}`}
    >
      <button
        type="button"
        class="workshop__gem"
        aria-label={`${gem.name} details`}
        onClick={() => setSelected(gem.id)}
      >
        <GemFx
          gem={gem}
          owned
          radiant={v.status === 'radiant'}
          size={40}
          effect={effects[gem.id]}
        />
      </button>
      <div class="workshop__main">
        <span class="workshop__name">{gem.name}</span>
        <div class="meter meter--radiant" aria-hidden="true">
          <div class="meter__fill" style={{ transform: `scaleX(${v.have / v.cost})` }} />
        </div>
        <span class="workshop__sub">
          {v.have}/{v.cost} duplicates · +{formatPercent(radiantBonus(gem))} income
        </span>
      </div>
      {v.status === 'ready' ? (
        <button
          type="button"
          class="btn btn--sm btn--radiant"
          onClick={() => makeRadiant(gem)}
          data-testid="workshop-radiant-btn"
        >
          Radiant
        </button>
      ) : v.status === 'radiant' ? (
        <span class="radiant-pill" data-testid="workshop-radiant-made">
          Radiant
        </span>
      ) : (
        <span class="workshop__sub">{v.cost - v.have} to go</span>
      )}
    </div>
  );

  const chargingShown = showAll ? charging : charging.slice(0, CHARGING_PREVIEW);
  const fiveStar = ready.length + charging.length + done.length;

  return (
    <div class="stack workshop" data-testid="screen-workshop">
      <Panel
        title="Radiant"
        testId="workshop-radiant"
        aside={
          <span data-testid="radiant-count">
            {done.length}/{family.length}
          </span>
        }
      >
        <p class="workshop__intro">
          Duplicates found past {starCap}★ charge a gem. A Radiant gem adds +50% of its base income
          bonus. Radiant lasts through Refine.
        </p>
        {fiveStar === 0 && (
          <p class="muted">
            No {starCap}★ gems yet. Star a gem up to {starCap}★ to start charging.
          </p>
        )}
        {ready.map(row)}
        {chargingShown.map(row)}
        {charging.length > CHARGING_PREVIEW && (
          <button
            type="button"
            class="btn btn--dim btn--block workshop__more"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? 'Show fewer' : `Show all ${charging.length} charging`}
          </button>
        )}
        {doneGrid.length > 0 && (
          <div class="workshop__grid workshop__more" data-testid="radiant-done-grid">
            {doneGrid.map(({ gem }) => (
              <button
                key={gem.id}
                type="button"
                class="workshop__tile"
                data-rarity={gem.rarity}
                aria-label={`${gem.name}, Radiant`}
                onClick={() => setSelected(gem.id)}
              >
                <GemFx gem={gem} owned radiant size={40} effect={effects[gem.id]} />
                <span class="workshop__cost">{gem.name}</span>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Craft"
        testId="workshop-craft"
        aside={<span>{formatNumber(actions.shards)} Shards</span>}
      >
        {!actions.craftUnlocked && (
          <p class="workshop__intro" data-testid="workshop-craft-locked">
            Buy Crafting Bench in Upgrades › Workshop to craft missing gems.
          </p>
        )}
        {pinned && (
          <p class="workshop__intro" data-testid="workshop-wishlist">
            Pinned: <strong>{pinned.name}</strong> · {formatNumber(actions.craftCost(pinned))}{' '}
            Shards
          </p>
        )}
        {missing.length === 0 ? (
          <p class="muted">Every gem found. Nothing to craft.</p>
        ) : (
          <div class="workshop__grid" data-testid="craft-grid">
            {RARITIES.flatMap((r) => missing.filter((g) => g.rarity === r)).map((gem) => {
              const cost = actions.craftCost(gem);
              return (
                <button
                  key={gem.id}
                  type="button"
                  class="workshop__tile"
                  data-rarity={gem.rarity}
                  data-pinned={actions.wishlist === gem.id ? 'true' : 'false'}
                  aria-label={`Undiscovered ${gem.rarity} gem, craft for ${formatNumber(cost)} Shards`}
                  onClick={() => setSelected(gem.id)}
                  data-testid={`craft-tile-${gem.id}`}
                >
                  <GemGlyph gem={gem} silhouette size={40} />
                  <span
                    class={`workshop__cost${actions.craftUnlocked && actions.shards >= cost ? ' workshop__cost--ok' : ''}`}
                  >
                    {actions.wishlist === gem.id ? '★ ' : ''}
                    {formatNumber(cost)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      {sel && (
        <GemDetailSheet
          gem={sel}
          entry={collection[sel.id]}
          onClose={() => setSelected(null)}
          actions={actions}
        />
      )}
    </div>
  );
}
