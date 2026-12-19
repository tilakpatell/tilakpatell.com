import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/device', () => ({ device: () => ({ detail: 'low' }) }));

const { BLUE_SIZE, TUNNELS, VIEW_RADIUS, blueTunnel, shipInTube, tubeFor, tunnelLight, tunnelMaker, warmTunnel } = await import('./tunnelStage');
const { BAKE } = await import('./tunnelVolume');
const { TUNNEL_LOOK } = await import('./tunnel');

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

describe('a tunnel asked for by name', () => {
  it('has the blue one here from the start, and draws it for a name it does not know', async () => {
    expect(Object.keys(TUNNELS)).toContain('hyperspace');
    expect(tunnelMaker('hyperspace')).toBe(blueTunnel);
    expect(tunnelMaker(undefined)).toBe(blueTunnel);
    expect(tunnelMaker('nonsense')).toBe(null);
    expect(await warmTunnel('nonsense')).toBe(null);
    expect(await warmTunnel('hyperspace')).toBe(blueTunnel);
  });
});

describe('a ship in the tube at its own size', () => {
  it('keeps the 100 m tube for an X-wing and the Falcon, each its true share of it', () => {
    expect(tubeFor(13.4)).toBe(BLUE_SIZE.unit);
    expect(tubeFor(34.75)).toBe(BLUE_SIZE.unit);
    expect(shipInTube(13.4)).toBeCloseTo((13.4 / 100) * VIEW_RADIUS, 9);
    expect(shipInTube(34.75) / shipInTube(13.4)).toBeCloseTo(34.75 / 13.4, 9);
  });
  it('widens the tube for a bigger ship, which never fills more of it than the Falcon', () => {
    expect(tubeFor(1600)).toBeGreaterThan(1600);
    expect(shipInTube(1600)).toBeLessThanOrEqual(shipInTube(34.75) + 1e-9);
    expect(shipInTube(0)).toBe(null);
    expect(shipInTube(undefined)).toBe(null);
  });
});
