import { useSignal } from '@preact/signals';
import type { TreeId, UpgradeNodeDef } from '@facet/content';
import { TREES } from '@facet/content';
import { formatNumber } from '@facet/engine';
import { Panel } from '../components/Panel';
import { dispatch } from '../dispatch';
import { useStore } from '../store-context';

const TREE_LABELS: Record<TreeId, string> = {
  mining: 'Turrets',
  packs: 'Packs',
  refinery: 'Refinery',
};

const TREE_BLURB: Record<TreeId, string> = {
  mining: 'Fire rate, bolts and crits. Dust scales with every shot.',
  packs: 'Cheaper, bigger, luckier packs.',
  refinery: 'Turn duplicates into progress.',
};

/** cost(level) = baseCost * costGrowth ^ level, in Shards. */
export const upgradeCost = (node: UpgradeNodeDef, level: number): number =>
  Math.ceil(node.baseCost * node.costGrowth ** level);

/** Three Shard trees as tabs; one tree visible at a time to keep rows tappable. */
export function UpgradesScreen() {
  const store = useStore();
  const tree = useSignal<TreeId>('mining');
  const state = store.state.value;
  const levels = state.run.upgrades;
  const shards = state.currencies.shards;
  const nodes = store.content.upgrades.filter((u) => u.tree === tree.value);

  return (
    <div class="stack" data-testid="screen-upgrades">
      <div class="segmented" role="tablist" aria-label="Upgrade tree">
        {TREES.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tree.value === id}
            class="segmented__btn"
            onClick={() => (tree.value = id)}
            data-testid={`tree-${id}`}
          >
            {TREE_LABELS[id]}
          </button>
        ))}
      </div>
      <p class="muted">{TREE_BLURB[tree.value]}</p>

      {nodes.length === 0 && (
        <Panel>
          <p class="muted" data-testid="upgrades-empty">
            No {TREE_LABELS[tree.value]} upgrades in the catalog yet.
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
        const requiredName = node.requires
          ? (store.content.upgrades.find((u) => u.id === node.requires)?.name ?? node.requires)
          : '';
        return (
          <div
            key={node.id}
            class={`row ${locked ? 'row--locked' : ''}`}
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
            </div>
            <button
              type="button"
              class={`btn btn--sm ${affordable && !maxed && !locked ? '' : 'btn--dim'}`}
              disabled={maxed || locked}
              onClick={() => dispatch(() => store.actions.buyUpgrade(node.id))}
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
