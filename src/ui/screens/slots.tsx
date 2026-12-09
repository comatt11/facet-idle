/**
 * Route slots owned by other work packages. WP3 replaces PacksSlot with the
 * pack opening screen; WP4 replaces CollectionSlot with the collection grid.
 * Keep the data-testid values: the shell's tests and e2e rely on them.
 */
import { Panel } from '../components/Panel';

export function PacksSlot() {
  return (
    <div class="stack" data-testid="screen-packs">
      <Panel title="Packs">
        <p class="muted">Pack opening screen (WP3) mounts here.</p>
      </Panel>
    </div>
  );
}

export function CollectionSlot() {
  return (
    <div class="stack" data-testid="screen-collection">
      <Panel title="Collection">
        <p class="muted">Collection screen (WP4) mounts here.</p>
      </Panel>
    </div>
  );
}
