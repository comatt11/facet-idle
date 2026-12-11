import { describe, expect, it } from 'vitest';
import { CONTENT } from '@facet/content';
import { createStore, fixtureRealmContent } from '@facet/engine';
import { deserialize, serialize, validateState } from './index';
import saveV4 from './fixtures/save-v4.json';

describe('Attune round-trips through save (E2)', () => {
  it('a real 20/20 v4 save attunes, saves and loads back unchanged', () => {
    const loaded = deserialize(JSON.stringify(saveV4));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const content = fixtureRealmContent(CONTENT);
    const st = createStore({ content, initial: loaded.state, now: () => loaded.state.lastSeen });
    const r = st.actions.attune('fire');
    expect(r.essence).toBeGreaterThanOrEqual(1);
    st.actions.buyEssencePerk('standing-orders');
    const s = st.state.value;
    expect(validateState(s)).toEqual([]);
    const back = deserialize(serialize(s));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.state).toEqual(s);
    expect(back.state.realm).toMatchObject({
      current: 'fire',
      attunes: 1,
      perks: ['standing-orders'],
    });
  });
});
