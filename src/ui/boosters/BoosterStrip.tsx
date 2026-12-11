import { useOptionalStore } from '../store-context';
import { BoosterCard } from './BoosterCard';
import { boosterColor, boosterSets, boosterTier } from './boosters';
import './boosters.css';

/** Owned booster cards as a row of mini cards (Power panel). */
export function BoosterStrip() {
  const store = useOptionalStore();
  if (!store) return null;
  const owned = boosterSets(store.content, store.state.value.collection);
  if (owned.length === 0) return null;
  return (
    <span class="booster-strip" data-testid="booster-strip">
      {owned.map((set) => (
        <BoosterCard
          key={set.id}
          set={set}
          color={boosterColor(store.content, set)}
          tier={boosterTier(set)}
          size="sm"
        />
      ))}
    </span>
  );
}
