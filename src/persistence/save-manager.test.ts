import { describe, expect, it } from 'vitest';
import { createInitialState } from '@facet/engine';
import type { GameState } from '@facet/engine';
import {
  BACKUP_KEY,
  createMemoryAdapter,
  createSaveManager,
  decodeImport,
  encodeExport,
  SAVE_KEY,
  serialize,
  summarizeSave,
} from './index';

const setup = () => {
  const adapter = createMemoryAdapter();
  let t = 1_000_000;
  const timers: { at: number; fn: () => void }[] = [];
  const clock = {
    now: () => t,
    advance(ms: number) {
      t += ms;
      for (const timer of timers.splice(0).sort((a, b) => a.at - b.at)) {
        if (timer.at <= t) timer.fn();
        else timers.push(timer);
      }
    },
  };
  const manager = createSaveManager(adapter, {
    now: clock.now,
    schedule: (fn, ms) => void timers.push({ at: t + ms, fn }),
  });
  const read = () => JSON.parse(adapter.get(SAVE_KEY) ?? 'null') as GameState | null;
  return { adapter, manager, clock, read, timers };
};

describe('SaveManager', () => {
  it('load reports missing on an empty store', () => {
    expect(setup().manager.load()).toEqual({ ok: false, reason: 'missing' });
  });

  it('save stamps lastSeen and incomeAtSave, then load round-trips', () => {
    const { manager, clock, read } = setup();
    const s = createInitialState({ now: 5 });
    s.currencies.dust = 42;
    manager.save(s, 12.5);
    expect(read()).toMatchObject({
      lastSeen: clock.now(),
      incomeAtSave: 12.5,
      currencies: { dust: 42 },
    });
    const r = manager.load();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.currencies.dust).toBe(42);
  });

  it('does not mutate the state it was given', () => {
    const { manager } = setup();
    const s = createInitialState({ now: 5 });
    manager.save(s, 1);
    expect(s.lastSeen).toBe(5);
    expect(s.incomeAtSave).toBe(0);
  });

  it('debounces to one write per second, keeping the latest state', () => {
    const { manager, clock, read, timers } = setup();
    const a = createInitialState({ now: 1 });
    a.currencies.dust = 1;
    const b = { ...a, currencies: { ...a.currencies, dust: 2 } };
    const c = { ...a, currencies: { ...a.currencies, dust: 3 } };
    manager.save(a, 1);
    expect(read()?.currencies.dust).toBe(1);
    clock.advance(200);
    manager.save(b, 1);
    clock.advance(200);
    manager.save(c, 1);
    expect(read()?.currencies.dust).toBe(1); // still the first write
    expect(timers.length).toBe(1);
    clock.advance(600); // 1 s after the first write
    expect(read()?.currencies.dust).toBe(3);
    expect(read()?.lastSeen).toBe(clock.now());
  });

  it('flush writes immediately even inside the cooldown', () => {
    const { manager, clock, read } = setup();
    const a = createInitialState({ now: 1 });
    manager.save(a, 1);
    clock.advance(100);
    manager.flush({ ...a, currencies: { ...a.currencies, dust: 9 } }, 7);
    expect(read()).toMatchObject({ currencies: { dust: 9 }, incomeAtSave: 7 });
  });

  it('keeps a corrupt save under the backup key and reports it', () => {
    const { adapter, manager } = setup();
    adapter.set(SAVE_KEY, '{broken');
    const r = manager.load();
    expect(r).toMatchObject({ ok: false, reason: 'corrupt' });
    expect(adapter.get(BACKUP_KEY)).toBe('{broken');
  });

  it('keeps an invalid save under the backup key', () => {
    const { adapter, manager } = setup();
    const bad = { ...createInitialState({ now: 1 }), currencies: 'nope' };
    adapter.set(SAVE_KEY, JSON.stringify(bad));
    expect(manager.load()).toMatchObject({ ok: false, reason: 'invalid' });
    expect(adapter.get(BACKUP_KEY)).toBe(JSON.stringify(bad));
  });

  it('hardReset removes the save and backs it up first', () => {
    const { adapter, manager } = setup();
    manager.save(createInitialState({ now: 1 }), 0);
    const before = adapter.get(SAVE_KEY);
    manager.hardReset();
    expect(adapter.get(SAVE_KEY)).toBeNull();
    expect(adapter.get(BACKUP_KEY)).toBe(before);
    expect(manager.load()).toEqual({ ok: false, reason: 'missing' });
  });
});

describe('export / import', () => {
  it('export is base64 of the JSON and import returns the same state', () => {
    const { manager } = setup();
    const s = createInitialState({ now: 1 });
    s.collection['ember-ruby'] = {
      stars: 1,
      overflow: 0,
      firstFound: 2,
      seen: true,
      radiant: false,
    };
    const encoded = manager.exportSave(s);
    expect(encoded).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(JSON.parse(atob(encoded))).toMatchObject({ collection: s.collection });
    const r = manager.importSave(encoded);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.collection).toEqual(s.collection);
  });

  it('import accepts raw JSON and surrounding whitespace', () => {
    const { manager } = setup();
    const s = createInitialState({ now: 1 });
    expect(manager.importSave(`  \n${serialize(s)}\n`).ok).toBe(true);
    expect(manager.importSave(`\n${encodeExport(serialize(s))}\n `).ok).toBe(true);
  });

  it('import rejects garbage without throwing and without writing', () => {
    const { manager, adapter } = setup();
    expect(manager.importSave('')).toMatchObject({ ok: false, reason: 'corrupt' });
    expect(manager.importSave('not a save!!')).toMatchObject({ ok: false, reason: 'corrupt' });
    expect(manager.importSave(btoa('[]'))).toMatchObject({ ok: false, reason: 'corrupt' });
    expect(adapter.get(SAVE_KEY)).toBeNull();
  });

  it('import does not apply the state', () => {
    const { manager, adapter } = setup();
    manager.importSave(manager.exportSave(createInitialState({ now: 1 })));
    expect(adapter.get(SAVE_KEY)).toBeNull();
  });

  it('encoding is UTF-8 safe', () => {
    const json = JSON.stringify({ name: 'Émeraude ✨' });
    expect(decodeImport(encodeExport(json))).toBe(json);
  });

  it('summarizeSave reports the fields the import diff shows', () => {
    const s = createInitialState({ now: 7 });
    s.stats.playTimeS = 120;
    s.stats.totalPacksOpened = 3;
    s.refines = 1;
    s.collection.x = { stars: 0, overflow: 0, firstFound: 1, seen: true, radiant: false };
    expect(summarizeSave(s)).toEqual({
      playTimeS: 120,
      uniqueGems: 1,
      totalPacksOpened: 3,
      refines: 1,
      lastSeen: 7,
      createdAt: 7,
    });
  });
});
