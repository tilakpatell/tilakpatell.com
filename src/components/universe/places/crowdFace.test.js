import { describe, expect, it } from 'vitest';
import { ASIDE, TAKE_MOST, contactOf, createCrowdFace, nearInto, waysOf } from './crowdFace';

const entry = (id, x, z, more = {}) => ({ id, body: 'bith', room: 'hall', x, y: 0, z, yaw: 0.5, tall: 1.8, r: 0.38, does: 'stand', group: null, seat: null, held: false, ...more });
function fakeCrowd(list) {
  const entries = list;
  return {
    entries: () => entries,
    released: [],
    restored: [],
    release(id) {
      const e = entries.find((x) => x.id === id);
      e.held = true;
      this.released.push(id);
      return e;
    },
    restore(id, at) {
      entries.find((x) => x.id === id).held = false;
      this.restored.push([id, at]);
      return true;
    },
    scatter: () => 2,
  };
}

describe('the crowd’s read-only face', () => {
  it('says who is near, nearest first, into rows it is handed, reusing them', () => {
    const es = [entry('a', 3, 0), entry('b', 1, 0, { does: 'sit', seat: 's1', group: 'g1' }), entry('c', 9, 0), entry('d', 2, 0, { held: true })];
    const out = [];
    expect(nearInto(es, [0, 0, 0], 5, out)).toBe(2);
    expect(out.slice(0, 2).map((r) => r.id)).toEqual(['b', 'a']);
    expect(out[0]).toMatchObject({ at: [1, 0, 0], facing: 0.5, height: 1.8, radius: 0.38, body: 'bith', doing: 'sit', live: false, room: 'hall', group: 'g1', seat: 's1' });
    const kept = new Set(out.slice(0, 2));
    es[0].x = 0.5;
    expect(nearInto(es, [0, 0, 0], 5, out)).toBe(2);
    expect(out[0].id).toBe('a');
    expect(new Set(out.slice(0, 2))).toEqual(kept);
  });

  it('tells a bump from a step aside', () => {
    expect(contactOf(0.5, 0.7)).toBe('bumped');
    expect(contactOf(0.7 + ASIDE / 2, 0.7)).toBe('aside');
    expect(contactOf(0.7 + ASIDE * 2, 0.7)).toBe(null);
  });

  it('gives a room’s ways as nodes, edges and its doors', () => {
    const w = waysOf([[{ x: 0, z: 0 }, { x: 4, z: 0 }], [{ x: 0, z: 0 }, { x: 0, z: 5 }]], [{ id: 'd1', a: 'hall', b: 'bay', x: 0, z: 0, w: 3, y1: 3.2 }, { id: 'd2', a: 'bay', b: 'lobby', x: 9, z: 9 }], 'hall');
    expect(w.nodes).toHaveLength(3);
    expect(w.edges).toHaveLength(2);
    expect(w.edges[0][0]).toBe(w.edges[1][0]);
    expect(w.doors).toEqual([{ id: 'd1', at: [0, 0, 0], width: 3, height: 3.2, to: 'bay' }]);
  });

  it('hands a body over with its figure, keeps it till given back, and counts each change', () => {
    const crowd = fakeCrowd([entry('a', 1, 0), entry('b', 2, 0)]);
    const face = createCrowdFace({ crowd, figureOf: (row) => ({ figure: row.id }) });
    const v0 = face.version;
    const got = face.take('a');
    expect(got).toMatchObject({ figure: { figure: 'a' }, at: [1, 0, 0], facing: 0.5, doing: 'stand', seat: null });
    expect(crowd.released).toEqual(['a']);
    expect(face.version).toBe(v0 + 1);
    expect(face.take('a')).toEqual({ figure: null, reason: 'taken' });
    expect(face.take('nobody')).toEqual({ figure: null, reason: 'gone' });
    const out = [];
    expect(face.near([0, 0, 0], 5, out)).toBe(1); // (a taken one is not among the crowd's)
    expect(face.giveBack('a')).toEqual({ ok: true });
    expect(crowd.restored).toEqual([['a', null]]);
    expect(face.version).toBe(v0 + 2);
    expect(face.giveBack('a')).toEqual({ ok: false, reason: 'not taken' });
  });

  it('says far where no figure can be made, and holds at most TAKE_MOST', () => {
    const crowd = fakeCrowd(Array.from({ length: TAKE_MOST + 2 }, (_, i) => entry(`p${i}`, i, 0)));
    expect(createCrowdFace({ crowd }).take('p0')).toEqual({ figure: null, reason: 'far' });
    const face = createCrowdFace({ crowd, figureOf: () => ({}) });
    for (let i = 0; i < TAKE_MOST; i++) expect(face.take(`p${i}`).figure).toBeTruthy();
    expect(face.take(`p${TAKE_MOST}`)).toEqual({ figure: null, reason: 'taken' });
  });

  it('refuses to give a body back where the placement would not stand it', () => {
    const crowd = fakeCrowd([entry('a', 1, 0)]);
    const face = createCrowdFace({ crowd, figureOf: () => ({}), legal: (room, x) => x < 5 });
    face.take('a');
    expect(face.giveBack('a', { at: [8, 0, 0] })).toEqual({ ok: false, reason: 'not legal' });
    expect(face.giveBack('a', { at: [3, 0, 1], facing: 1 })).toEqual({ ok: true });
    expect(crowd.restored[0]).toEqual(['a', { x: 3, z: 1, yaw: 1, does: undefined }]);
  });

  it('never scatters a home station’s crowd, and does where a fight is allowed', () => {
    const crowd = fakeCrowd([entry('a', 1, 0)]);
    expect(createCrowdFace({ crowd }).scatter([0, 0, 0], { radius: 5 })).toBe(0);
    const fight = createCrowdFace({ crowd, scatterOk: true });
    const v = fight.version;
    expect(fight.scatter([0, 0, 0], { radius: 5, to: [{ x: 9, z: 9 }] })).toBe(2);
    expect(fight.version).toBe(v + 1);
  });

  it('tells whoever listens of a step aside or a bump, and stops when told', () => {
    const face = createCrowdFace({ crowd: fakeCrowd([]) });
    const got = [];
    const stop = face.on('bumped', (e) => got.push(e));
    face.emit('bumped', { id: 'a', by: 'visitor', speed: 2 });
    face.emit('aside', { id: 'b', by: 'visitor', speed: 1 });
    stop();
    face.emit('bumped', { id: 'c', by: 'visitor', speed: 2 });
    expect(got).toEqual([{ id: 'a', by: 'visitor', speed: 2 }]);
  });

  it('turns nobody where the crowd has no live ones', () => {
    expect(createCrowdFace({ crowd: fakeCrowd([]) }).notice([0, 0, 0], { radius: 5 })).toBe(0);
  });
});
