import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { message } from '../../../runtime/cutscene/protocol';
import { readLoadout } from '../../universe/outfit';
import { STOCK } from '../../universe/paint';

// The worker as it runs, its film, stage and loop stand-ins (Node has no WebCodecs, no WebGL and no
// frames to wait on), its ship the map’s own dressShip over an RV, whose model comes over a stand-in
// and needs no canvas to paint
const h = vi.hoisted(() => ({ stage: null, film: null, step: null, take: null, draw: null, frames: true }));

vi.mock('../../../runtime/cutscene/stage', () => ({
  createStage: vi.fn(() => {
    h.stage = {
      world: {},
      camera: {},
      setSize: vi.fn(),
      setLight: vi.fn(async () => {}),
      setShip: vi.fn(),
      prepare: vi.fn(async () => {}),
      draw: vi.fn((frame) => {
        frame?.close();
        return h.draw ? h.draw() : Promise.resolve();
      }),
      dispose: vi.fn(),
    };
    return h.stage;
  }),
}));

vi.mock('../../../runtime/cutscene/film', () => ({
  createFilm: vi.fn((options) => {
    h.film = {
      options,
      prime: vi.fn(async () => {}),
      ahead: vi.fn(),
      frameAt: vi.fn((id, t) => (h.frames ? { timestamp: Math.round(t * 1e6), close: vi.fn() } : null)),
      drop: vi.fn(),
      dispose: vi.fn(),
    };
    return h.film;
  }),
}));

vi.mock('../../../runtime/cutscene/loop', () => ({
  runLoop: vi.fn((step) => {
    h.step = step;
    return vi.fn();
  }),
}));

vi.mock('../../universe/shared/dress', async () => {
  const { dressShip } = await vi.importActual('../../universe/shipDress');
  const plumes = () => ({
    exhaust: { mount: vi.fn(), fit: vi.fn(), paint: vi.fn(), mounted: vi.fn(), set: vi.fn(), update: vi.fn(), dispose: vi.fn() },
    engines: { update: vi.fn(), dispose: vi.fn() },
  });
  return { dressShip, createPlumes: vi.fn(plumes), shipMaps: vi.fn(async () => ({})), takeShip: vi.fn((kind, level) => h.take(kind, level)) };
});

const { Group, Mesh, BoxGeometry, MeshStandardMaterial } = await import('three');

// the RV’s model, as its file gives it
function modelFile() {
  const g = new Group();
  g.name = 'model';
  g.add(new Mesh(new BoxGeometry(1, 0.3, 2), new MeshStandardMaterial()));
  return g;
}

const posted = [];
const flush = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
const beats = () => posted.filter((m) => m.type === 'beat');

async function begin() {
  vi.resetModules();
  await import('./worker');
  self.onmessage({
    data: message('start', { canvas: {}, width: 1280, height: 720, ratio: 1, world: 'hogwarts', way: 'dive', firstVisit: true, dress: { kind: 'rv', loadout: readLoadout({ paint: STOCK }) }, level: 'high', tier: 'mid' }),
  });
}

describe('the cutscene’s worker', () => {
  beforeEach(() => {
    posted.length = 0;
    Object.assign(h, { stage: null, film: null, step: null, take: null, draw: null, frames: true });
    vi.stubGlobal('self', { postMessage: vi.fn((m) => posted.push(m)), close: vi.fn() });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => ({ ok: true, status: 200, url, json: async () => ({ fps: 24, frames: 84, codec: 'avc1.640028', light: { exposure: 1 }, sky: null }) })),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('says it is up as it hears `start`, before anything is fetched', async () => {
    h.take = vi.fn(async () => modelFile());
    await begin();
    expect(posted[0]).toEqual({ type: 'up' });
    expect(fetch).toHaveBeenCalledTimes(0);
  });

  it('mounts the ship’s own model before its scene begins, and posts no beat till a frame is drawn', async () => {
    const made = modelFile();
    h.take = vi.fn(async () => made);
    await begin();
    await vi.waitFor(() => expect(h.step).toBeTypeOf('function'));
    expect(h.take).toHaveBeenCalledWith('rv', 'high'); // the detail the map sent, independent of the film’s tier
    expect(made.parent).not.toBeNull(); // (on, before the first frame)
    expect(h.stage.draw).not.toHaveBeenCalled();
    expect(beats()).toHaveLength(0);
    // nothing out of the film yet: no beat
    h.frames = false;
    h.step(0);
    h.step(16);
    await flush();
    expect(h.stage.draw).not.toHaveBeenCalled();
    expect(beats()).toHaveLength(0);
    // a frame, and its drawing under way: still none
    h.frames = true;
    let drawn;
    h.draw = () => new Promise((resolve) => (drawn = resolve));
    h.step(32);
    await flush();
    expect(h.stage.draw).toHaveBeenCalledTimes(1);
    expect(beats()).toHaveLength(0);
    // drawn: the first beat goes
    drawn();
    await flush();
    expect(beats()).toEqual([expect.objectContaining({ act: 2, beat: 'first', clip: 'dive-in' })]);
    expect(h.stage.setShip).toHaveBeenCalledTimes(1);
  });

  it('a model not on SHIP_WAIT after start is never mounted, and is let go: the stand-in plays the scene', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const made = modelFile();
    const freed = vi.spyOn(made.children[0].geometry, 'dispose');
    let arrive;
    h.take = vi.fn(() => new Promise((resolve) => (arrive = resolve)));
    const startedAt = performance.now();
    await begin();
    await vi.waitFor(() => expect(h.stage?.setShip).toHaveBeenCalled());
    // (SHIP_WAIT from start, however long the scene took to get its film and ship ready)
    await vi.advanceTimersByTimeAsync(Math.max(0, startedAt + 2900 - performance.now()));
    expect(h.step).toBeNull(); // (still waiting for it)
    await vi.advanceTimersByTimeAsync(200);
    expect(h.step).toBeTypeOf('function');
    h.step(0);
    await flush();
    expect(beats()).toHaveLength(1);
    arrive(made);
    await flush();
    expect(made.parent).toBeNull();
    expect(freed).toHaveBeenCalled();
    expect(h.stage.setShip).toHaveBeenCalledTimes(1);
    const [group] = h.stage.setShip.mock.calls[0];
    expect(group.getObjectByName('model')).toBeUndefined();
  });

  it('a film that fails once it is playing ends the scene with its error', async () => {
    h.take = vi.fn(async () => modelFile());
    await begin();
    await vi.waitFor(() => expect(h.step).toBeTypeOf('function'));
    h.step(0);
    await flush();
    h.film.options.onError('dive-in', new Error('film-stalled'));
    expect(posted.at(-1)).toEqual({ type: 'error', why: 'film-stalled' });
    expect(self.close).toHaveBeenCalled();
    expect(h.step(16)).toBe(false);
  });

  it('once the world is ready, decodes the outro ahead to where a skip lands in it', async () => {
    h.take = vi.fn(async () => modelFile());
    await begin();
    await vi.waitFor(() => expect(h.step).toBeTypeOf('function'));
    expect(h.film.ahead).not.toHaveBeenCalled();
    self.onmessage({ data: message('ready') });
    // (the arrival’s 3.5 s, less the half second a skip leaves of it)
    expect(h.film.ahead).toHaveBeenCalledWith('dive-station', 3);
    expect(h.film.prime).toHaveBeenCalledWith('dive-station');
  });
});
