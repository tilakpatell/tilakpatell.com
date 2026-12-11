import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import script from './worlds/hogwarts/script';
import { FIRST_MS, SILENT_MS, createOverlay, optionFor, readiness } from './overlay';

class FakeWorker {
  constructor() {
    this.posted = [];
    this.terminated = false;
    this.onmessage = null;
  }
  postMessage(m, transfer) {
    this.posted.push({ m, transfer });
  }
  terminate() {
    this.terminated = true;
  }
  say(type, fields = {}) {
    this.onmessage?.({ data: { type, ...fields } });
  }
  types() {
    return this.posted.map((p) => p.m.type);
  }
  last() {
    return this.posted.at(-1).m;
  }
}

const scene = { to: '/hogwarts', script, way: 'dive', firstVisit: true, dress: { kind: 'xwing', loadout: {} }, colour: '#b8c8e8', level: 'high', tier: 'high' };

function overlay(over = {}) {
  const worker = new FakeWorker();
  const canvas = { offscreen: true };
  const calls = { views: [], dissolve: [], done: 0, fallback: [] };
  const o = createOverlay({
    scene,
    worker,
    canvas,
    size: { width: 1440, height: 900, ratio: 1 },
    onView: (v) => calls.views.push(v),
    onDissolve: (ms) => calls.dissolve.push(ms),
    onDone: () => (calls.done += 1),
    onFallback: (why) => calls.fallback.push(why),
    ...over,
  });
  return { o, worker, canvas, calls };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the cutscene’s overlay', () => {
  it('starts the worker on the canvas it hands over, with what the page knows', () => {
    const { worker, canvas } = overlay();
    const [{ m, transfer }] = worker.posted;
    expect(m).toMatchObject({ type: 'start', canvas, width: 1440, height: 900, ratio: 1, world: 'hogwarts', way: 'dive', firstVisit: true, dress: { kind: 'xwing' }, level: 'high', tier: 'high' });
    expect(transfer).toEqual([canvas]);
  });

  it('shows the colour at once and the canvas once the thread speaks', () => {
    const { o, worker } = overlay();
    expect(o.view().shown).toBe(false);
    worker.say('beat', { act: 2, beat: 'first', clip: 'dive-in', holding: false });
    expect(o.view()).toMatchObject({ shown: true, card: true, choice: null });
  });

  it('shows the choice and posts the key pressed, once', () => {
    const { o, worker } = overlay();
    worker.say('beat', { act: 2, beat: 'first', clip: 'dive-in', holding: false });
    expect(o.key('ArrowRight')).toBe(false); // (no choice open yet)
    worker.say('beat', { act: 2, beat: 'choice', clip: 'dive-in', holding: false });
    expect(o.view().card).toBe(false);
    expect(o.view().choice.options.map((x) => x.id)).toEqual(['towers', 'water']);
    expect(o.key('d')).toBe(true);
    expect(worker.last()).toEqual({ type: 'choose', option: 'water' });
    expect(o.view().choice.chosen).toBe('water');
    expect(o.key('ArrowLeft')).toBe(false);
    worker.say('beat', { act: 2, beat: 'branch', clip: 'dive-water', choice: 'water', holding: false });
    expect(o.view().choice).toBeNull();
  });

  it('takes a pad’s direction as a key', () => {
    const { o, worker } = overlay();
    worker.say('beat', { act: 2, beat: 'choice', clip: 'dive-in', holding: false });
    expect(o.pad('left')).toBe(true);
    expect(worker.last()).toEqual({ type: 'choose', option: 'towers' });
  });

  it('posts ready once the page has drawn, and then offers the skip', () => {
    const { o, worker } = overlay();
    worker.say('beat', { act: 2, beat: 'hold', clip: 'dive-hold', holding: true });
    expect(o.key('Enter')).toBe(false);
    o.ready();
    o.ready();
    expect(worker.types().filter((t) => t === 'ready')).toHaveLength(1);
    expect(o.view().skip).toBe(true);
    expect(o.key('Enter')).toBe(true);
    expect(worker.last()).toEqual({ type: 'skip' });
    expect(o.view().skip).toBe(false);
  });

  it('tells the dissolve and its length, and ends on done', () => {
    const { o, worker, calls } = overlay();
    worker.say('beat', { act: 2, beat: 'outro', clip: 'dive-station', holding: false });
    o.ready();
    worker.say('dissolve', { ms: 400 });
    expect(calls.dissolve).toEqual([400]);
    expect(o.view()).toMatchObject({ dissolving: true, skip: false });
    worker.say('done');
    expect(calls.done).toBe(1);
    expect(worker.last()).toEqual({ type: 'stop' });
    expect(worker.terminated).toBe(true);
  });

  it('hands over to the way cover if the thread is silent for 2 s', () => {
    const { worker, calls } = overlay();
    vi.advanceTimersByTime(SILENT_MS - 1);
    expect(calls.fallback).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(calls.fallback).toEqual(['silent']);
    expect(worker.terminated).toBe(true);
  });

  it('calls the page’s timers as themselves, as a browser insists', () => {
    // (a browser’s setTimeout called as a method of another object throws “Illegal invocation”; node’s does not)
    const own = (f) =>
      function (...a) {
        if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
        return f(...a);
      };
    vi.stubGlobal('setTimeout', own(() => 7));
    vi.stubGlobal('clearTimeout', own(() => {}));
    try {
      const { o } = overlay();
      expect(() => o.end()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a thread up in time has FIRST_MS to draw its first frame, its loading included', () => {
    const { worker, calls } = overlay();
    worker.say('up');
    vi.advanceTimersByTime(FIRST_MS - 1);
    expect(calls.fallback).toEqual([]);
    expect(calls.views).toEqual([]); // (up shows nothing: the sheet and its colour stay)
    vi.advanceTimersByTime(1);
    expect(calls.fallback).toEqual(['slow']);
    expect(worker.terminated).toBe(true);
  });

  it('a thread that speaks in time is not handed over', () => {
    const { worker, calls } = overlay();
    worker.say('beat', { act: 2, beat: 'first', clip: 'dive-in', holding: false });
    vi.advanceTimersByTime(SILENT_MS * 2);
    expect(calls.fallback).toEqual([]);
  });

  it('hands over to the way cover on the thread’s error', () => {
    const { worker, calls } = overlay();
    worker.say('beat', { act: 2, beat: 'first', clip: 'dive-in', holding: false });
    worker.say('error', { why: 'film-stalled' });
    expect(calls.fallback).toEqual(['film-stalled']);
    expect(worker.terminated).toBe(true);
  });

  it('ends at once when told to, and hears nothing after', () => {
    const { o, worker, calls } = overlay();
    o.end();
    expect(worker.types()).toEqual(['start', 'stop']);
    expect(worker.terminated).toBe(true);
    worker.onmessage?.({ data: { type: 'done' } });
    vi.advanceTimersByTime(SILENT_MS);
    o.ready();
    expect(calls.done).toBe(0);
    expect(calls.fallback).toEqual([]);
    expect(worker.types()).toEqual(['start', 'stop']);
  });

  it('pauses the thread while the tab is hidden', () => {
    const { o, worker } = overlay();
    o.hide();
    o.show();
    o.resize(1180, 820, 2);
    expect(worker.types().slice(1)).toEqual(['hide', 'show', 'size']);
    expect(worker.last()).toEqual({ type: 'size', width: 1180, height: 820, ratio: 2 });
  });

  it('passes a failed world on once', () => {
    const { o, worker } = overlay();
    o.failed();
    o.failed();
    expect(worker.types().filter((t) => t === 'failed')).toHaveLength(1);
  });
});

describe('a choice’s keys', () => {
  const choice = script.ways.dive.choice;
  it('picks by the map’s own keys and the pad’s directions', () => {
    expect(optionFor(choice, { key: 'ArrowLeft' }).id).toBe('towers');
    expect(optionFor(choice, { key: 'A' }).id).toBe('towers');
    expect(optionFor(choice, { key: 'ArrowRight' }).id).toBe('water');
    expect(optionFor(choice, { pad: 'right' }).id).toBe('water');
    expect(optionFor(choice, { key: 'w' })).toBeNull();
    expect(optionFor(null, { key: 'a' })).toBeNull();
  });
});

describe('whether the world behind is ready', () => {
  it('is not, on a quiet page that has never shown its world drawing (the map’s, still up while the world’s code comes)', () => {
    const ready = readiness(150);
    for (let now = 0; now <= 6400; now += 50) expect(ready({ now, here: true, drawing: false })).toBe(false);
  });

  it('is, once its world has drawn and the page has been quiet for the settle', () => {
    const ready = readiness(150);
    expect(ready({ now: 0, here: true, drawing: false })).toBe(false);
    expect(ready({ now: 50, here: true, drawing: true })).toBe(false);
    expect(ready({ now: 4000, here: true, drawing: true })).toBe(false);
    expect(ready({ now: 4050, here: true, drawing: false })).toBe(false);
    expect(ready({ now: 4150, here: true, drawing: false })).toBe(false);
    expect(ready({ now: 4200, here: true, drawing: false })).toBe(true);
  });

  it('starts its settle again if the world draws again, and counts nothing off the page it went to', () => {
    const ready = readiness(150);
    expect(ready({ now: 0, here: false, drawing: true })).toBe(false);
    expect(ready({ now: 100, here: true, drawing: false })).toBe(false); // (drawing seen elsewhere is not its world)
    expect(ready({ now: 200, here: true, drawing: true })).toBe(false);
    expect(ready({ now: 250, here: true, drawing: false })).toBe(false);
    expect(ready({ now: 350, here: true, drawing: true })).toBe(false);
    expect(ready({ now: 400, here: true, drawing: false })).toBe(false);
    expect(ready({ now: 550, here: true, drawing: false })).toBe(true);
  });
});
