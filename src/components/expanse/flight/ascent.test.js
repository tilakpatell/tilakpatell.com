import { describe, expect, it, vi } from 'vitest';
import { ASCENT, createAscent } from './ascent';

const flush = () => new Promise((r) => setTimeout(r, 0));

const fakes = ({ canHandOver = true, shown = true, made = { module: { id: 'universe' }, props: { risen: true } } } = {}) => {
  const rt = { canHandOver: vi.fn(() => canHandOver), handover: vi.fn(async (m, p, h, opts) => ((rt.wantedThen = opts.wanted()), shown)) };
  const box = {};
  const o = {
    runtime: () => rt,
    world: vi.fn(() => made),
    host: () => box,
    go: vi.fn(),
    fallback: vi.fn(),
    wait: vi.fn(() => Promise.resolve()),
  };
  return { rt, box, o };
};

describe('createAscent', () => {
  it('hands the canvas over to the map, held, and the route goes once it is shown', async () => {
    const { rt, box, o } = fakes();
    const a = createAscent(o);
    a.start();
    expect(a.on()).toBe(true);
    await flush();
    expect(rt.handover).toHaveBeenCalledTimes(1);
    const [module, props, host, opts] = rt.handover.mock.calls[0];
    expect(module).toEqual({ id: 'universe' });
    expect(props).toEqual({ risen: true });
    expect(host).toBe(box);
    expect(opts.held).toBe(true);
    expect(opts.fade).toBe(ASCENT.fade);
    expect(o.wait).toHaveBeenCalledWith(ASCENT.least);
    expect(rt.wantedThen).toBe(true);
    expect(opts.wanted()).toBe(false); // (gone: the map is the page's now)
    expect(o.go).toHaveBeenCalledTimes(1);
    expect(o.fallback).not.toHaveBeenCalled();
    expect(a.on()).toBe(false);
  });

  it('takes a world given as a promise', async () => {
    const { rt, o } = fakes();
    o.world = () => Promise.resolve({ module: { id: 'universe' }, props: {} });
    createAscent(o).start();
    await flush();
    expect(rt.handover).toHaveBeenCalledTimes(1);
    expect(o.go).toHaveBeenCalledTimes(1);
  });

  it('starts once', async () => {
    const { rt, o } = fakes();
    const a = createAscent(o);
    a.start();
    a.start();
    await flush();
    expect(rt.handover).toHaveBeenCalledTimes(1);
  });

  it('makes the map behind the climb with less motion too: never a cover', async () => {
    const { rt, o } = fakes();
    o.reduced = () => true; // (no longer asked: less motion is no reason for a cover)
    createAscent(o).start();
    await flush();
    expect(rt.handover).toHaveBeenCalledTimes(1);
    expect(o.fallback).not.toHaveBeenCalled();
  });

  it.each([
    ['a device that keeps one world', (o) => (o.can = () => false)],
    ['no box', (o) => (o.host = () => null)],
  ])('keeps the cover and the route with %s, at once', (_, set) => {
    const { rt, o } = fakes();
    set(o);
    createAscent(o).start();
    expect(o.fallback).toHaveBeenCalledTimes(1);
    expect(rt.handover).not.toHaveBeenCalled();
    expect(o.go).not.toHaveBeenCalled();
  });

  it.each([
    ['no world', { made: null }],
    ['another renderer', { canHandOver: false }],
    ['a handover refused', { shown: false }],
  ])('falls back to the cover and the route with %s', async (_, given) => {
    const { o } = fakes(given);
    createAscent(o).start();
    await flush();
    expect(o.fallback).toHaveBeenCalledTimes(1);
    expect(o.go).not.toHaveBeenCalled();
  });

  it('falls back when the handover throws', async () => {
    const { rt, o } = fakes();
    rt.handover = vi.fn(async () => {
      throw new Error('lost');
    });
    createAscent(o).start();
    await flush();
    expect(o.fallback).toHaveBeenCalledTimes(1);
  });

  it('stopped meanwhile: the map is no longer wanted, and nothing goes', async () => {
    const { rt, o } = fakes();
    let finish;
    rt.handover = vi.fn((m, p, h, opts) => new Promise((r) => (finish = () => r(opts.wanted()))));
    const a = createAscent(o);
    a.start();
    await flush();
    a.stop();
    finish();
    await flush();
    expect(o.go).not.toHaveBeenCalled();
    expect(o.fallback).not.toHaveBeenCalled();
  });
});
