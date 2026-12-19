import { afterEach, describe, expect, it, vi } from 'vitest';
import { release } from '../../../lib/capital/flown';
import * as orders from '../../../lib/capital/orders';
import { BAY } from '../../../lib/capital/hangar';
import { STEERAGE } from './officer';
import { createWatch } from './watch';

afterEach(() => {
  release('destroyer');
  vi.restoreAllMocks();
});

describe('the tour’s hold on the flown ship', () => {
  it('stands you at the station it spawns you at, and at none at the lift', () => {
    const w = createWatch();
    expect(w.spawn('command')).toMatchObject({ room: 'bridge', station: 'command' });
    expect(w.station).toBe('command');
    const bare = createWatch({ deck: { rooms: [{ id: 'corridor', x: 0, z: 0 }], lift: { room: 'corridor', x: 0, z: 0 }, stations: {} } });
    expect(bare.spawn('gunnery').station).toBeNull();
    expect(bare.station).toBeNull();
  });

  it('leaves a station you walk away from', () => {
    const w = createWatch();
    const at = w.spawn('command');
    w.walk(at.room, at.x + 0.5, at.z);
    expect(w.station).toBe('command');
    w.walk(at.room, at.x, at.z + 3);
    expect(w.station).toBeNull();
    w.spawn('hangar');
    w.walk('corridor', 0, -24);
    expect(w.station).toBeNull();
  });

  it('refuses in the scene an order given from the wrong station, and says why', () => {
    const w = createWatch();
    w.spawn('gunnery');
    expect(w.give({ type: 'course', yaw: 1, pitch: 0, throttle: 1 })).toEqual({ ok: false, why: 'station' });
    expect(w.why).toBe('station');
    expect(w.ship().course.yaw).toBe(0);
    w.stand(null);
    expect(w.give({ type: 'launch' }).why).toBe('station');
    w.stand('command');
    expect(w.give({ type: 'course', yaw: 1, pitch: 0, throttle: 1 }).ok).toBe(true);
    expect(w.why).toBeNull();
  });

  it('sends the officer’s orders and the player’s to the one function', () => {
    const spy = vi.spyOn(orders, 'order');
    const w = createWatch();
    w.spawn('hangar');
    w.give({ type: 'launch' });
    expect(spy.mock.calls.at(-1)[1]).toMatchObject({ type: 'launch', by: 'player', station: 'hangar' });
    for (let t = 0; t < 1; t += 0.05) w.step(0.05);
    const officer = spy.mock.calls.filter(([, o]) => o.by === 'officer');
    expect(officer.length).toBeGreaterThan(0);
    expect(officer[0][1]).toMatchObject({ type: 'course', throttle: STEERAGE });
  });

  it('leaves the helm to the player while they are aboard', () => {
    const w = createWatch();
    w.spawn('command');
    w.give({ type: 'course', yaw: 0.5, pitch: 0, throttle: 1 });
    for (let t = 0; t < 3; t += 0.05) w.step(0.05);
    expect(w.ship().course).toEqual({ yaw: 0.5, pitch: 0, throttle: 1, strafe: 0, hover: 0 });
    expect(w.ship().last).toEqual({ type: 'course', by: 'player' });
    expect(w.pose.yaw).toBeGreaterThan(0);
  });

  it('has the officer fight the ship on while the player is out, and takes it level', () => {
    const w = createWatch();
    w.spawn('command');
    w.give({ type: 'course', yaw: 1, pitch: 1, throttle: 1 });
    for (let t = 0; t < 20; t += 0.05) w.step(0.05);
    expect(w.pose.pitch).toBeGreaterThan(0.05);
    w.stand('hangar');
    expect(w.give({ type: 'launch' }).ok).toBe(true);
    for (let t = 0; t < BAY.launch + 60; t += 0.05) w.step(0.05);
    expect(w.ship().bay.phase).toBe('flying');
    expect(w.ship().last.by).toBe('officer');
    expect(w.ship().course.yaw).toBe(0);
    expect(Math.abs(w.pose.pitch)).toBeLessThan(0.05);
    expect(w.give({ type: 'course', yaw: 1 }).why).toBe('away');
  });

  it('has the officer heave to when the fighter comes home, so the bay is still for the landing', () => {
    const w = createWatch();
    w.spawn('hangar');
    w.give({ type: 'launch' });
    w.fighter = { at: [0, 0, -9000] };
    for (let t = 0; t < 60; t += 0.05) w.step(0.05);
    expect(w.ship().course.throttle).toBe(STEERAGE);
    expect(w.ship().motion.speed).toBeGreaterThan(5);
    w.fighter = { at: [w.pose.at[0], w.pose.at[1] - 400, w.pose.at[2]] };
    for (let t = 0; t < 30; t += 0.05) {
      w.fighter = { at: [w.pose.at[0], w.pose.at[1] - 400, w.pose.at[2]] };
      w.step(0.05);
    }
    expect(w.ship().course.throttle).toBe(0);
    expect(w.ship().motion.speed).toBe(0);
  });

  it('tells whoever listens of every step, with the ship and its pose', () => {
    const w = createWatch();
    const seen = [];
    const off = w.onStep((e) => seen.push(e));
    const first = w.step(0.05);
    off();
    w.step(0.05);
    expect(seen).toHaveLength(1);
    expect(seen[0].ship).toBe(first);
    expect(seen[0].pose).toEqual({ at: [0, 0, 0], yaw: 0, pitch: 0 });
  });

  it('gives the Destroyer her own guns: the hull’s eight heavy turrets, four a beam, with the rules’ ion and point-defence', () => {
    const ids = Object.keys(createWatch().ship().batteries);
    const heavy = Object.values(createWatch().ship().batteries).filter((b) => b.kind === 'heavy');
    expect(heavy.map((b) => b.id).sort()).toEqual(['port-1', 'port-2', 'port-3', 'port-4', 'starboard-1', 'starboard-2', 'starboard-3', 'starboard-4']);
    expect(heavy.every((b) => (b.id.startsWith('port') ? b.at[0] < 0 && b.facing < 0 : b.at[0] > 0 && b.facing > 0))).toBe(true);
    expect(ids.filter((id) => id.startsWith('ion')).length).toBe(2);
    expect(ids.filter((id) => id.startsWith('defence')).length).toBe(4);
    expect(createWatch().ship().systems['battery:starboard-4'].health).toBeGreaterThan(0);
  });

  it('is the same ship from two watches of the one hull', () => {
    const a = createWatch();
    const b = createWatch();
    a.spawn('command');
    a.give({ type: 'target', id: 'cruiser-1' });
    expect(b.ship().target).toBe('cruiser-1');
  });
});
