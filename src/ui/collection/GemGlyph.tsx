/** Collection gem glyph: WP7's low-poly renderer with the WP4 props. */
import type { GemDef } from '@facet/content';
import { Gem, gemElement } from '../art';

export function GemGlyph({
  gem,
  silhouette = false,
  radiant = false,
  size = 40,
}: {
  gem: GemDef;
  silhouette?: boolean;
  radiant?: boolean;
  size?: number;
}) {
  return (
    <Gem
      cut={gem.cut}
      colors={gem.colors}
      rarity={gem.rarity}
      element={silhouette ? undefined : gemElement(gem)}
      size={size}
      silhouette={silhouette}
      radiant={radiant}
      class={silhouette ? 'gem-glyph gem-glyph--silhouette' : 'gem-glyph'}
    />
  );
}
