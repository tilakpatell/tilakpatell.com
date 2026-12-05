import { describe, expect, it } from 'vitest';
import { ENTERED, STAFF_ROOMS } from './index';
import { ROOMS, hasRoom } from '../index';
import { LOCAL, solidsOf } from '../host';
import { LANDINGS } from '../../rules/staircases';
import { SPOTS, spotById } from '../../rules/paths';
import { SUBJECTS } from '../../rules/timetable';
import { SQUARE } from './arithmancy';
import { teacher, whereNow } from './shell';
import * as THREE from 'three';

const inside = (b, [x, z]) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
const blocked = (solids, [x, z], r = 0.35) => solids.some((c) => Math.hypot(x - c.at[0], z - c.at[1]) < c.r + r);
const known = (id) => hasRoom(id) || Boolean(LOCAL[id]);
const load = async (id) => (await STAFF_ROOMS[id].load()).default;

describe('the staff’s rooms', () => {
  it('registers each, lazily, and reaches each by a real door', async () => {
    for (const id of Object.keys(STAFF_ROOMS)) {
      expect(hasRoom(id), id).toBe(true);
      expect(ROOMS[id]).toBe(STAFF_ROOMS[id]);
      const from = ENTERED[id];
      const landing = LANDINGS.find((l) => l.id === from);
      if (landing) expect(landing.doors, id).toContain(id);
      // (a room gone into from the grounds has its spot on the Map there: rules/paths.js)
      else if (from === 'grounds') expect(spotById(id)?.inside, id).toBe(id);
      else expect(known(from), `${id} from ${from}`).toBe(true);
    }
  });

  it('stands you inside its walls, clear of its furniture, with its things to use inside too', async () => {
    for (const id of Object.keys(STAFF_ROOMS)) {
      const room = await load(id);
      expect(room.id).toBe(id);
      const { spec } = room;
      const at = [spec.spawn.at[0], spec.spawn.at[2]];
      expect(inside(spec.bounds, at), id).toBe(true);
      expect(blocked(solidsOf(spec.colliders), at), id).toBe(false);
      for (const c of solidsOf(spec.colliders)) expect(Number.isFinite(c.r) && c.r > 0, id).toBe(true);
    }
  });

  it('marks the Map’s spot of each room as inside it, and every classroom on the timetable is a room', () => {
    for (const id of Object.keys(STAFF_ROOMS)) {
      const s = SPOTS.find((x) => x.id === id);
      expect(s?.inside, id).toBe(id);
    }
    for (const s of Object.values(SUBJECTS)) {
      const spot = spotById(s.room);
      // (a room, or the grounds: the greenhouses, the lawn, the paddock)
      if (spot.inside) expect(known(spot.inside), s.name).toBe(true);
    }
  });

  it('lays the Arithmancy floor as a true square: every row, column and diagonal fifteen', () => {
    const sums = [...SQUARE.map((r) => r.reduce((a, b) => a + b)), ...[0, 1, 2].map((j) => SQUARE.reduce((a, r) => a + r[j], 0)), SQUARE[0][0] + SQUARE[1][1] + SQUARE[2][2], SQUARE[0][2] + SQUARE[1][1] + SQUARE[2][0]];
    expect(new Set(sums)).toEqual(new Set([15]));
    expect(new Set(SQUARE.flat()).size).toBe(9);
  });

  it('stands a teacher only when their day has them there, and says where the Map has them when not', () => {
    const said = [];
    const toast = (t) => said.push(t);
    const tell = (type, data) => said.push([type, data]);
    const group = new THREE.Group();
    // (a Monday’s eleven o’clock: McGonagall teaching; a Monday’s two in the morning: in bed in Gryffindor)
    let clock = 3 * 24 + 11.6;
    const t = teacher({ rt: null, who: 'mcgonagall', at: [0, 0, 0], spot: 'transfiguration', props: { clock: () => clock, week: 4 }, tell, toast, group });
    expect(whereNow('mcgonagall', { clock: () => clock, week: 4 })).toBe('transfiguration');
    expect(t.here()).toBe(true);
    t.door.act();
    expect(said.at(-1)).toEqual(['met', { who: 'mcgonagall', room: null }]);
    clock = 3 * 24 + 2;
    expect(t.here()).toBe(false);
    t.door.act();
    expect(said.at(-1)).toMatch(/isn’t here just now\. The Map has Gryffindor Tower/);
    // (and with no clock told, always there: a check, a test)
    expect(teacher({ rt: null, who: 'lupin', at: [0, 0, 0], spot: 'defence', group }).here()).toBe(true);
    t.live.dispose();
  });
});
