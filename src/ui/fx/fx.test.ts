import { beforeEach, describe, expect, it } from 'vitest';
import { collectTo, setFxReducedMotion } from './layer';
import { pending, pendingBatch } from './pending';

describe('pending amounts', () => {
  beforeEach(() => (pending.value = {}));

  it('holds amounts back and releases them piecemeal or all at once', () => {
    const a = pendingBatch({ shards: 30, collection: 2 });
    const b = pendingBatch({ shards: 5 });
    expect(pending.value).toEqual({ shards: 35, collection: 2 });
    a.release('shards', 10);
    a.release('collection', 1);
    expect(pending.value).toEqual({ shards: 25, collection: 1 });
    a.releaseAll();
    expect(pending.value).toEqual({ shards: 5, collection: 0 });
    // Releasing more than the batch holds never eats another batch's amount.
    a.release('shards', 100);
    expect(pending.value.shards).toBe(5);
    b.releaseAll();
    expect(pending.value.shards).toBe(0);
  });

  it('collect without a target or under reduced motion lands immediately', () => {
    setFxReducedMotion(true);
    let arrived = 0;
    collectTo('shards', { x: 0, y: 0 }, { count: 3, colors: ['#fff'], onArrive: () => arrived++ });
    expect(arrived).toBe(1);
    setFxReducedMotion(false);
  });
});
