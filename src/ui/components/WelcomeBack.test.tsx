import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/preact';
import type { Content } from '@facet/content';
import type { GameStore, OfflineResult } from '@facet/engine';
import { StoreProvider } from '../store-context';
import { WelcomeBack } from './WelcomeBack';

const gem = (id: string, rarity: Content['gems'][number]['rarity']): Content['gems'][number] => ({
  id,
  name: id.toUpperCase(),
  family: 'ember',
  rarity,
  cut: 'round',
  colors: ['#fff', '#000'],
  flavor: '',
});
const content: Content = {
  gems: [gem('c1', 'common'), gem('e1', 'epic'), gem('r1', 'rare')],
  packs: [],
  upgrades: [],
  prismPerks: [],
  sets: [],
  relicEffects: [],
  achievements: [],
  lodeTraits: [],
  seals: [],
  commissions: [],
  emplacements: [],
  focusElements: [],
  realms: [],
  essencePerks: [],
};
const card = (gemId: string, isNew = false) => ({
  gemId,
  isNew,
  starsAfter: 0,
  shards: 0,
  dust: 0,
  forced: false,
});

const mount = (result: OfflineResult, onCollect = vi.fn()) => {
  // The modal only reads `content`; a full store would need a catalog that passes validateContent.
  const store = { content } as GameStore;
  const utils = render(
    <StoreProvider value={store}>
      <WelcomeBack result={result} onCollect={onCollect} />
    </StoreProvider>,
  );
  return { ...utils, onCollect };
};

describe('WelcomeBack', () => {
  it('shows time away, dust and a Collect button', () => {
    const { getByTestId, getByText, onCollect } = mount({
      elapsedS: 7200,
      awayS: 7200,
      dust: 1234567,
      opened: [],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });
    expect(getByText('2h 0m')).toBeTruthy();
    expect(getByTestId('welcome-back-dust').textContent).toBe('1.23M');
    fireEvent.click(getByText('Collect'));
    expect(onCollect).toHaveBeenCalledOnce();
  });

  it('notes when the cap applied', () => {
    const { container } = mount({
      elapsedS: 28800,
      awayS: 100000,
      dust: 0,
      opened: [],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });
    expect(container.querySelector('.welcome-back__cap')?.textContent).toContain('8h 0m');
  });

  it('renders opened cards sorted by rarity, best first, with NEW badges', () => {
    const { getByTestId } = mount({
      elapsedS: 60,
      awayS: 60,
      dust: 0,
      opened: [
        {
          tier: 'rough',
          cards: [card('c1'), card('e1', true)],
          newGems: 1,
          starsGained: 0,
          shards: 0,
          keysDropped: 0,
          setsCompleted: [],
        },
        {
          tier: 'rough',
          cards: [card('r1')],
          newGems: 0,
          starsGained: 0,
          shards: 0,
          keysDropped: 0,
          setsCompleted: [],
        },
      ],
      haul: [],
      lodesBroken: 0,
      colossusDamage: 0,
    });
    const items = Array.from(getByTestId('welcome-back-grid').querySelectorAll('li'));
    expect(items.map((li) => li.querySelector('.welcome-back__gem')?.textContent)).toEqual([
      'E1',
      'R1',
      'C1',
    ]);
    expect(items[0]?.classList.contains('rarity-epic')).toBe(true);
    expect(items[0]?.querySelector('.welcome-back__badge')?.textContent).toBe('NEW');
  });
});
