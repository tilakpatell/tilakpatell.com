import { describe, expect, it, vi } from 'vitest';
import { DESCENT, createDescent } from './descent';

const tick = async (n = 6) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const BEGIN = { type: 'land', what: 'begin', id: 'E:1,0:3:0', to: '/to/E:1,0:3:0?at=1,2,3', state: { row: { id: 'E:1,0:3:0' } } };

// the page round a descent: the map's handle, a runtime whose handover the test finishes by hand,
// and the route kept
const page = (o = {}) => {
  const made = { module: { id: 'flight' }, props: { spec: 1 } };
  const handle = {
    host: vi.fn(() => ({ box: true })),
    landHold: vi.fn(() => true),
    landSkip: vi.fn(() => true),
    landRelease: vi.fn(() => true),
    landFree: vi.fn(() => true),
    landKeep: vi.fn(() => true),
    landWorld: vi.fn(async () => made),
    ...o.handle,
  };
  const over = { opts: null, done: null };
  const heard = new Map();
  const events = { on: vi.fn((type, fn) => (heard.set(type, fn), () => heard.delete(type))), heard };
  const rt = {
    events,
    canHandOver: vi.fn(() => true),
    handover: vi.fn((module, props, host, opts) => {
      over.opts = opts;
      return new Promise((r) => (over.done = r));
    }),
    ...o.rt,
  };
  const go = vi.fn();
  const ahead = vi.fn();
  const descent = createDescent({ runtime: () => rt, handle: () => handle, go, ahead, reduced: () => Boolean(o.reduced), can: () => o.can ?? true });
  return { descent, handle, rt, go, ahead, over, made };
};

describe('the one-shot way down, the page’s half', () => {
  it('holds the dive, makes the flight’s world behind it, lets the dive go once it is made, and goes when the view is whole', async () => {
    const p = page();
    p.descent.heard(BEGIN);
    expect(p.handle.landHold).toHaveBeenCalledWith(BEGIN.id);
    expect(p.ahead).toHaveBeenCalledWith(BEGIN.to);
    expect(p.descent.on()).toBe(true);
    await tick();
    expect(p.handle.landWorld).toHaveBeenCalledWith(BEGIN.to, BEGIN.state, { reduced: false });
    expect(p.rt.handover).toHaveBeenCalledWith(p.made.module, p.made.props, { box: true }, expect.objectContaining({ fade: DESCENT.fade, held: true }));
    expect(p.over.opts.wanted()).toBe(true);
    // made and prepared: the dive is let go; the runtime waits on the view going whole
    let waited = false;
    p.over.opts.after.then(() => (waited = true));
    p.over.opts.onBuilt();
    expect(p.handle.landRelease).toHaveBeenCalledWith(BEGIN.id);
    await tick();
    expect(waited).toBe(false);
    p.descent.heard({ type: 'land', what: 'whole', id: BEGIN.id });
    await tick();
    expect(waited).toBe(true);
    expect(p.go).not.toHaveBeenCalled();
    // the world is the flight's now: the route goes, with the dive's own state
    p.over.done(true);
    await tick();
    expect(p.go).toHaveBeenCalledWith(BEGIN.to, BEGIN.state);
    expect(p.handle.landFree).not.toHaveBeenCalled();
    expect(p.descent.on()).toBe(false);
  });

  it('skips to the held view without releasing the gate or navigating', async () => {
    const p = page();
    expect(p.descent.skip()).toBe(false);
    p.descent.heard(BEGIN);
    await tick();
    expect(p.descent.skip()).toBe(true);
    expect(p.handle.landSkip).toHaveBeenCalledWith(BEGIN.id);
    expect(p.handle.landRelease).not.toHaveBeenCalled();
    expect(p.go).not.toHaveBeenCalled();
    p.descent.stop();
    expect(p.descent.skip()).toBe(false);
  });

  it('gives the dive back to its own hand-off when the world can’t be made behind it', async () => {
    for (const o of [{ rt: { canHandOver: vi.fn(() => false) } }, { handle: { landWorld: vi.fn(async () => null) } }, { handle: { landWorld: vi.fn(async () => Promise.reject(new Error('no'))) } }, { rt: { handover: vi.fn(async () => false) } }, { rt: { handover: vi.fn(async () => Promise.reject(new Error('no'))) } }]) {
      const p = page(o);
      p.descent.heard(BEGIN);
      await tick(12);
      expect(p.handle.landFree).toHaveBeenCalledWith(BEGIN.id);
      expect(p.go).not.toHaveBeenCalled();
      expect(p.descent.on()).toBe(false);
    }
  });

  it('makes the world behind the dive with less motion too, its view held still: never a cover', async () => {
    const p = page({ reduced: true });
    p.descent.heard(BEGIN);
    await tick();
    expect(p.handle.landHold).toHaveBeenCalledWith(BEGIN.id);
    expect(p.handle.landWorld).toHaveBeenCalledWith(BEGIN.to, BEGIN.state, { reduced: true });
    expect(p.rt.handover).toHaveBeenCalledTimes(1);
  });

  it('keeps the hold for as long as the world being made tells its progress, and hears no more once it has gone', async () => {
    const p = page();
    p.descent.heard(BEGIN);
    await tick();
    const told = p.rt.events.heard.get('prepare');
    told({ module: 'flight', value: 0.3, step: 'ground' });
    told({ module: 'universe', value: 0.3, step: 'load' }); // (another world's: not this one's)
    expect(p.handle.landKeep).toHaveBeenCalledTimes(1);
    expect(p.handle.landKeep).toHaveBeenCalledWith(BEGIN.id);
    p.descent.heard({ type: 'land', what: 'cancel', id: BEGIN.id });
    expect(p.rt.events.heard.has('prepare')).toBe(false);
  });

  it('leaves the dive alone where none is made: a device that makes no world behind another, no route, no box, a dive that won’t hold', async () => {
    for (const o of [{ can: false }, { handle: { host: () => null } }, { handle: { landHold: vi.fn(() => false) } }]) {
      const p = page(o);
      p.descent.heard(BEGIN);
      await tick();
      expect(p.rt.handover).not.toHaveBeenCalled();
      expect(p.descent.on()).toBe(false);
    }
    const p = page();
    p.descent.heard({ type: 'land', what: 'begin', id: 'potter' });
    expect(p.handle.landHold).not.toHaveBeenCalled();
  });

  it('drops the world being made when the scene gives the dive up, and never goes', async () => {
    const p = page();
    p.descent.heard(BEGIN);
    await tick();
    p.descent.heard({ type: 'land', what: 'cancel', id: BEGIN.id });
    expect(p.over.opts.wanted()).toBe(false);
    expect(p.descent.on()).toBe(false);
    p.over.done(false);
    await tick();
    expect(p.go).not.toHaveBeenCalled();
    expect(p.handle.landFree).not.toHaveBeenCalled();
  });

  it('drops it as the page goes, too', async () => {
    const p = page();
    p.descent.heard(BEGIN);
    await tick();
    p.descent.stop();
    expect(p.over.opts.wanted()).toBe(false);
    p.over.done(true);
    await tick();
    expect(p.go).not.toHaveBeenCalled();
  });

  it('does not wait on a dive that is no longer there to say its view is whole', async () => {
    const p = page({ handle: { landRelease: vi.fn(() => false) } });
    p.descent.heard(BEGIN);
    await tick();
    let waited = false;
    p.over.opts.after.then(() => (waited = true));
    p.over.opts.onBuilt();
    await tick();
    expect(waited).toBe(true);
  });

  it('makes one at a time, and hears only its own dive', async () => {
    const p = page();
    p.descent.heard(BEGIN);
    p.descent.heard({ ...BEGIN, id: 'E:1,0:3:2' });
    expect(p.handle.landHold).toHaveBeenCalledTimes(1);
    await tick();
    p.descent.heard({ type: 'land', what: 'cancel', id: 'E:9,9:9:9' });
    expect(p.descent.on()).toBe(true);
    p.descent.heard({ type: 'crash', id: BEGIN.id });
    expect(p.descent.on()).toBe(true);
  });
});
