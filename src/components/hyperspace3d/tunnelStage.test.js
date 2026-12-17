import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/device', () => ({ device: () => ({ detail: 'low' }) }));

const { ARRIVE, BEATS, BLUE_SIZE, beatOf, blueTunnel, jumpBeat, onJumpBeat, setJumpBeat, tunnelLight } = await import('./tunnelStage');
const { T } = await import('./timeline');
const { BAKE } = await import('./tunnelVolume');
const { TUNNEL_LOOK } = await import('./tunnel');

describe('a tunnel handed to the stage: the five beats', () => {
  it('runs open, in, inside, out, arrive, in that order, each from 0 to 1', () => {
    expect(BEATS).toEqual(['open', 'in', 'inside', 'out', 'arrive']);
    let last = -1;
    for (let t = 0; t <= T.end + ARRIVE; t += 10) {
      const { beat, into, progress } = beatOf(t);
      const i = BEATS.indexOf(beat);
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
      expect(into).toBeGreaterThanOrEqual(0);
      expect(into).toBeLessThanOrEqual(1);
      expect(progress).toBeGreaterThanOrEqual(0);
      expect(progress).toBeLessThanOrEqual(1);
    }
    expect(last).toBe(BEATS.length - 1);
  });
  it('goes in at the jump, is inside from the flash, out as the far end opens, arrives as the tunnel ends', () => {
    expect(beatOf(T.jump - 1).beat).toBe('open');
    expect(beatOf(T.jump).beat).toBe('in');
    expect(beatOf(T.flash).beat).toBe('inside');
    expect(beatOf(T.tunnel).beat).toBe('out');
    expect(beatOf(T.end).beat).toBe('arrive');
    expect(beatOf(T.end + ARRIVE + 500)).toEqual({ beat: 'arrive', into: 1, progress: 1 });
    expect(beatOf((T.flash + T.tunnel) / 2).into).toBeCloseTo(0.5, 6);
  });
  it('tells whoever listens, once a change, and takes them off again', () => {
    const heard = [];
    const off = onJumpBeat((b) => heard.push(b?.beat ?? null));
    setJumpBeat(beatOf(0));
    setJumpBeat(beatOf(10));
    setJumpBeat(beatOf(T.jump));
    setJumpBeat(null);
    off();
    setJumpBeat(beatOf(T.flash));
    expect(heard).toEqual(['open', 'in', null]);
    expect(jumpBeat()?.beat).toBe('inside');
    setJumpBeat(null);
  });
});

describe('the blue tunnel, in metres', () => {
  it('is the bake in tube radii of BLUE_SIZE.unit metres: its walls, its loop, its speed', () => {
    expect(BLUE_SIZE.walls).toEqual([BAKE.rhoIn * BLUE_SIZE.unit, BAKE.rhoOut * BLUE_SIZE.unit]);
    expect(BLUE_SIZE.loop).toBe(BAKE.period * BLUE_SIZE.unit);
    expect(BLUE_SIZE.speed).toBeCloseTo(((TUNNEL_LOOK.flow * 0.3) / 0.8) * BLUE_SIZE.unit, 6);
    expect(BLUE_SIZE.heart).toBe(BLUE_SIZE.walls[1]); // (it does not narrow: its far end is perspective)
  });
  it('fits an X-wing and the Falcon each as its own size: both well inside the clear core, neither lost in it', () => {
    const [inner] = BLUE_SIZE.walls;
    for (const length of [13.4, 34.75]) {
      expect(length).toBeLessThan(inner); // (the walls never touch it)
      expect(length / inner).toBeGreaterThan(0.2); // (and it is no speck in them)
    }
  });
});

describe('the blue tunnel, as the stage takes it', () => {
  const make = () => {
    const disposed = [];
    const tunnel = blueTunnel({ level: 'low', seed: 7, load: (u) => ({ done: Promise.resolve(), cancel() {}, dispose: () => disposed.push(u) }) });
    return { tunnel, disposed };
  };
  it('says its name, size, seed and level, and has its one program’s uniforms', () => {
    const { tunnel } = make();
    expect(tunnel.name).toBe('hyperspace');
    expect(tunnel.size).toBe(BLUE_SIZE);
    expect(tunnel.seed).toBe(7);
    expect(tunnel.level).toBe('low');
    expect(tunnel.uniforms.uTime).toBeDefined();
    expect(tunnel.uniforms.uVolOn).toBeDefined();
  });
  it('lights the ship from its heart ahead and from its walls as they pass, none when it is not there', () => {
    const { tunnel } = make();
    const lit = tunnel.light(3.3, 1);
    expect(lit.key.dir[2]).toBeLessThan(-0.9); // (from ahead: down the tunnel is -z)
    expect(lit.key.level).toBeGreaterThan(0.6);
    expect(lit.walls).toHaveLength(2);
    expect(lit.walls[0].level + lit.walls[1].level).toBeGreaterThan(0);
    const none = tunnel.light(3.3, 0);
    expect(none.key.level).toBe(0);
    for (const w of none.walls) expect(w.level).toBe(0);
    expect(tunnelLight(3.3, 1, TUNNEL_LOOK)).toEqual(lit);
  });
  it('frees its cube once and no more', () => {
    const { tunnel, disposed } = make();
    tunnel.dispose();
    tunnel.dispose();
    expect(disposed).toHaveLength(1);
  });
});
