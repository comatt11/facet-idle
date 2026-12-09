import { describe, expect, it } from 'vitest';
import { createInitialState } from '@facet/engine';
import { createMemoryAdapter, serialize } from './index';

describe('persistence scaffold', () => {
  it('serialize is plain JSON', () => {
    const s = createInitialState({ now: 1 });
    expect(JSON.parse(serialize(s))).toEqual(s);
  });
  it('memory adapter round-trips', () => {
    const a = createMemoryAdapter();
    a.set('k', 'v');
    expect(a.get('k')).toBe('v');
    a.remove('k');
    expect(a.get('k')).toBeNull();
  });
});
