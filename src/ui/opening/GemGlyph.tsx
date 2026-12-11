/**
 * Reveal gem: WP7's low-poly renderer inside the .gem-spin wrapper that drives
 * the spin-in and idle spin.
 */
import type { GemDef } from '@facet/content';
import { Gem, gemElement } from '../art';

export function GemGlyph({ gem, size = 72 }: { gem: GemDef; size?: number }) {
  return (
    <span class="gem-spin">
      <Gem
        cut={gem.cut}
        colors={gem.colors}
        rarity={gem.rarity}
        element={gemElement(gem)}
        size={size}
      />
    </span>
  );
}
