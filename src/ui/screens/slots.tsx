/**
 * Route slots: the Packs tab (shop + WP3 reveal) and the WP4 collection grid.
 * Keep the data-testid values: the shell's tests and e2e rely on them.
 */
import { CollectionScreen } from '../collection';
import { PacksScreen } from '../packs';

export function PacksSlot({ onCollection }: { onCollection?: () => void }) {
  return <PacksScreen {...(onCollection ? { onCollection } : {})} />;
}

export function CollectionSlot() {
  return (
    <div class="stack" data-testid="screen-collection">
      <CollectionScreen />
    </div>
  );
}
