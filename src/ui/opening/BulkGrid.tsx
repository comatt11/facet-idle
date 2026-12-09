/**
 * Bulk open: no fan, sorted grid highest rarity first, same per-rarity glow,
 * no shake or slow-mo. Cards fade in with a short stagger.
 */
import type { PackTier } from '@facet/content';
import { Card } from './Card';
import type { CardView } from './revealMachine';

export function BulkGrid({
  cards,
  tier,
  reducedMotion,
  speed,
}: {
  cards: CardView[];
  tier: PackTier;
  reducedMotion: boolean;
  speed: number;
}) {
  return (
    <div class="bulk" data-testid="bulk-grid">
      {cards.map((v, i) => (
        <Card
          key={`${v.card.gemId}-${i}`}
          view={v}
          tier={tier}
          stage={null}
          fanned
          index={Math.min(i, 12)}
          reducedMotion={reducedMotion}
          speed={speed}
        />
      ))}
    </div>
  );
}
