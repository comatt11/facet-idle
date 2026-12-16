import { describe, expect, it } from 'vitest';
import { CONTENT, TREES } from '@facet/content';
import { levelLabel, treeBranches } from './UpgradesScreen';

const branches = (tree: string) =>
  treeBranches(CONTENT.upgrades.filter((u) => u.tree === tree)).map((b) => ({
    label: b.label,
    ids: b.nodes.map((n) => n.id),
  }));

describe('Upgrades screen branches', () => {
  it('puts the root first, then one group per root child, every node once', () => {
    for (const tree of TREES) {
      const nodes = CONTENT.upgrades.filter((u) => u.tree === tree);
      const groups = treeBranches(nodes);
      expect(groups[0]!.label, tree).toBeNull();
      expect(groups[0]!.nodes.map((n) => n.requires)).toEqual([undefined]);
      expect(groups.flatMap((g) => g.nodes).length).toBe(nodes.length);
      for (const g of groups.slice(1)) expect(g.label, tree).toBeTruthy();
    }
  });

  it('groups tier-2 nodes under their branch', () => {
    expect(branches('breaker')).toEqual([
      { label: null, ids: ['boss-clock'] },
      { label: 'Bosses', ids: ['heavy-rounds', 'pressure'] },
      { label: 'Breaks', ids: ['finisher', 'follow-through'] },
      { label: 'Cores', ids: ['core-tap', 'assay'] },
    ]);
    const fire = branches('mining').find((b) => b.label === 'Fire rate')!;
    expect(fire.ids).toEqual(['overclock', 'twin-barrels', 'third-barrel', 'calibration']);
  });

  it('labels endless nodes by level only', () => {
    const calibration = CONTENT.upgrades.find((u) => u.id === 'calibration')!;
    const twin = CONTENT.upgrades.find((u) => u.id === 'twin-barrels')!;
    expect(levelLabel(calibration, 3)).toBe('Lv 3');
    expect(levelLabel(twin, 0)).toBe('0/1');
  });
});
