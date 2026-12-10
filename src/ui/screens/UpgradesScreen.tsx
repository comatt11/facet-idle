import { useSignal } from '@preact/signals';
import type { TreeId, UpgradeNodeDef } from '@facet/content';
import { TREES } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { BatteryPreview, kickPreview, nodeValues, noteTurretUpgrade } from '../battery';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { pop } from '../fx';
import { upgradesSegment } from '../nav';
import type { UpgradesSegment } from '../screens';
import { useStore } from '../store-context';
import { RefineScreen } from './RefineScreen';

const TREE_LABELS: Record<TreeId, string> = {
  mining: 'Turrets',
  packs: 'Packs',
  refinery: 'Workshop',
};

const TREE_BLURB: Record<TreeId, string> = {
  mining: 'Fire rate, bolts and crits. Dust scales with every shot.',
  packs: 'Cheaper, bigger, luckier packs.',
  refinery: 'Turn duplicates into progress.',
};

/** cost(level) = baseCost * costGrowth ^ level, in Shards. */
export const upgradeCost = (node: UpgradeNodeDef, level: number): number =>
  Math.ceil(node.baseCost * node.costGrowth ** level);

/** Shards are spent per-tree; ready = unlocked, not maxed, affordable now. */
function readyNodes(
  upgrades: readonly UpgradeNodeDef[],
  levels: Record<string, number>,
  shards: number,
  tree: TreeId,
): number {
  return upgrades.filter((u) => {
    const level = levels[u.id] ?? 0;
    return (
      u.tree === tree &&
      level < u.maxLevel &&
      (!u.requires || (levels[u.requires] ?? 0) >= 1) &&
      shards >= upgradeCost(u, level)
    );
  }).length;
}

/**
 * Upgrades tab: the three Shard trees, then Prisms (Refine, Prism perks,
 * automation). One segment visible at a time to keep rows tappable.
 */
export function UpgradesScreen() {
  const store = useStore();
  const seg = upgradesSegment.value;
  const state = store.state.value;
  const refineReady = store.derived.canRefine.value && store.derived.refinePreview.value >= 1;
  const segments: UpgradesSegment[] = [...TREES, 'prisms'];
  return (
    <div class="stack" data-testid="screen-upgrades">
      <div class="segmented" role="tablist" aria-label="Upgrades">
        {segments.map((id) => {
          const ready =
            id === 'prisms'
              ? 0
              : readyNodes(store.content.upgrades, state.run.upgrades, state.currencies.shards, id);
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={seg === id}
              class="segmented__btn"
              onClick={() => (upgradesSegment.value = id)}
              data-testid={`tree-${id}`}
            >
              {id === 'prisms' ? 'Prisms' : TREE_LABELS[id]}
              {ready > 0 && (
                <span class="segmented__count" data-testid={`tree-ready-${id}`}>
                  {ready}
                </span>
              )}
              {id === 'prisms' && refineReady && (
                <span
                  class="segmented__count segmented__count--dot"
                  data-testid="tree-ready-prisms"
                  aria-label="Refine ready"
                />
              )}
            </button>
          );
        })}
      </div>
      {seg === 'prisms' ? <RefineScreen /> : <ShardTree tree={seg} />}
    </div>
  );
}

function ShardTree({ tree }: { tree: TreeId }) {
  const store = useStore();
  const state = store.state.value;
  const levels = state.run.upgrades;
  const shards = state.currencies.shards;
  const nodes = store.content.upgrades.filter((u) => u.tree === tree);
  const lastBought = useSignal<string | null>(null);
  const buy = (node: UpgradeNodeDef, el: HTMLElement) => {
    const ok = dispatch(() => (store.actions.buyUpgrade(node.id), true));
    if (ok !== true) return;
    lastBought.value = node.id;
    pop(el.closest('.row')?.querySelector('.row__level'), 1.5);
    if (tree === 'mining') {
      // T8: the preview fires a salvo at once; the Mine plays a wave on return.
      kickPreview(node.effect.kind);
      noteTurretUpgrade(node.id);
      pop(el.closest('.row')?.querySelector('.row__vals'), 1.3);
    }
  };

  return (
    <div class="stack" data-testid={`tree-view-${tree}`}>
      <p class="muted">{TREE_BLURB[tree]}</p>
      {tree === 'mining' && <BatteryPreview />}

      {nodes.length === 0 && (
        <Panel>
          <p class="muted" data-testid="upgrades-empty">
            No {TREE_LABELS[tree]} upgrades in the catalog yet.
          </p>
        </Panel>
      )}

      {nodes.map((node) => {
        const level = levels[node.id] ?? 0;
        const maxed = level >= node.maxLevel;
        const requiredLevel = node.requires ? (levels[node.requires] ?? 0) : 1;
        const locked = requiredLevel < 1;
        const cost = upgradeCost(node, level);
        const affordable = shards >= cost;
        const vals = tree === 'mining' && !locked ? nodeValues(node, state, store.content) : null;
        const requiredName = node.requires
          ? (store.content.upgrades.find((u) => u.id === node.requires)?.name ?? node.requires)
          : '';
        return (
          <div
            key={node.id}
            class={`row ${locked ? 'row--locked' : ''} ${affordable && !maxed && !locked ? 'row--ready' : ''} ${lastBought.value === node.id ? 'row--bought' : ''}`}
            onAnimationEnd={() => {
              if (lastBought.peek() === node.id) lastBought.value = null;
            }}
            data-testid={`upgrade-${node.id}`}
          >
            <div class="row__main">
              <div class="row__title">
                {node.name}
                <span class="row__level">
                  {level}/{node.maxLevel}
                </span>
              </div>
              <div class="row__desc">{locked ? `Requires ${requiredName}` : node.description}</div>
              {vals && (
                <div class="row__vals" data-testid={`upgrade-vals-${node.id}`}>
                  <span data-testid={`upgrade-now-${node.id}`}>{vals.now}</span>
                  {vals.next !== null && (
                    <>
                      {' → '}
                      <span class="row__vals-next" data-testid={`upgrade-next-${node.id}`}>
                        {vals.next}
                      </span>
                    </>
                  )}
                  {vals.unit && <span class="row__vals-unit"> {vals.unit}</span>}
                </div>
              )}
            </div>
            <button
              type="button"
              class={`btn btn--sm ${affordable && !maxed && !locked ? '' : 'btn--dim'}`}
              disabled={maxed || locked}
              onClick={(e) => buy(node, e.currentTarget)}
              aria-label={`Buy ${node.name}`}
            >
              {maxed ? 'MAX' : `${formatNumber(cost)} ◈`}
            </button>
          </div>
        );
      })}
    </div>
  );
}
