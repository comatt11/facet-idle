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

const TREE_LABELS: Record<TreeId, string> = {
  mining: 'Turrets',
  packs: 'Packs',
  refinery: 'Workshop',
  breaker: 'Breaker',
};

const TREE_BLURB: Record<TreeId, string> = {
  mining: 'Fire rate, bolts and crits. Dust scales with every shot.',
  packs: 'Cheaper, bigger, luckier packs.',
  refinery: 'Turn duplicates into progress.',
  breaker: 'Break lodes faster: boss timer, boss damage, finishers and cores.',
};

/**
 * Branch headings, keyed by the node that starts the branch (a child of the
 * tree's root). A node belongs to the branch of the root child it requires
 * through; the root sits above every branch. Unknown heads use the head's name.
 */
const BRANCH_LABELS: Readonly<Record<string, string>> = {
  overclock: 'Fire rate',
  'crit-cores': 'Crits',
  'second-mine': 'Turrets',
  'steady-hands': 'Taps',
  'lucky-cut': 'Luck',
  'quick-tear': 'Opening',
  'crafting-bench': 'Crafting',
  'star-polish': 'Spare duplicates',
  'fusion-press': 'Fusion',
  'heavy-rounds': 'Bosses',
  finisher: 'Breaks',
  'core-tap': 'Cores',
};

export interface Branch {
  /** Head node id, or 'root'. */
  id: string;
  /** Null for the tree's root (no heading). */
  label: string | null;
  nodes: UpgradeNodeDef[];
}

/** One tree's nodes as the root, then one group per root child, in catalog order. */
export function treeBranches(nodes: readonly UpgradeNodeDef[]): Branch[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const headOf = (n: UpgradeNodeDef): string | null => {
    let cur = n;
    for (let guard = 0; guard < 50 && cur.requires; guard++) {
      const parent = byId.get(cur.requires);
      if (!parent) break;
      if (!parent.requires) return cur.id;
      cur = parent;
    }
    return null;
  };
  const root: Branch = { id: 'root', label: null, nodes: [] };
  const groups = new Map<string, Branch>();
  for (const n of nodes) {
    const head = headOf(n);
    if (head === null) {
      root.nodes.push(n);
      continue;
    }
    let g = groups.get(head);
    if (!g) {
      g = { id: head, label: BRANCH_LABELS[head] ?? byId.get(head)!.name, nodes: [] };
      groups.set(head, g);
    }
    g.nodes.push(n);
  }
  return [root, ...groups.values()].filter((b) => b.nodes.length > 0);
}

/** "3/5", or "Lv 3" for an endless node. */
export const levelLabel = (node: UpgradeNodeDef, level: number): string =>
  Number.isFinite(node.maxLevel) ? `${level}/${node.maxLevel}` : `Lv ${level}`;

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
 * Upgrades tab: the four Shard trees. One segment visible at a time to keep
 * rows tappable. Prisms (Refine, Prism perks, automation) live on the Goals tab.
 */
export function UpgradesScreen() {
  const store = useStore();
  const seg = upgradesSegment.value;
  const state = store.state.value;
  const segments: readonly UpgradesSegment[] = TREES;
  return (
    <div class="stack" data-testid="screen-upgrades">
      <div
        class={`segmented${segments.length >= 4 ? ' segmented--4' : ''}`}
        role="tablist"
        aria-label="Upgrades"
      >
        {segments.map((id) => {
          const ready = readyNodes(
            store.content.upgrades,
            state.run.upgrades,
            state.currencies.shards,
            id,
          );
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
              {TREE_LABELS[id]}
              {ready > 0 && (
                <span class="segmented__count" data-testid={`tree-ready-${id}`}>
                  {ready}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ShardTree tree={seg} />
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

  const row = (node: UpgradeNodeDef) => {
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
            <span class="row__level">{levelLabel(node, level)}</span>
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
          {maxed ? 'MAX' : `${formatNumber(cost)} ✦`}
        </button>
      </div>
    );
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

      {treeBranches(nodes).map((branch) => (
        <div key={branch.id} class="stack" data-testid={`branch-${branch.id}`}>
          {branch.label && <h3 class="branch__title">{branch.label}</h3>}
          {branch.nodes.map(row)}
        </div>
      ))}
    </div>
  );
}
