import { describe, expect, it } from 'vitest';
import { SECTOR, parseSpaceId, spaceId } from '../../../lib/space/address';
import { starSeen, starStops, starTint } from '../../../lib/space/starSky';
import { leadJob, starLight } from '../../expanse/gen/job';
import { LEAD, UNIVERSE, leadSystem } from '../../expanse/shared/gen';
import { STAR_SKY, createStarBook, starReach } from './stars';

const REACH = 2;
const SIDE = 2 * REACH + 1;
// the ship: a little off the middle of a sector one layer up, so the old flat chart’s layer is among those held
const C = [10, 1, -7];
const P = [C[0] * SECTOR + 1000, C[1] * SECTOR - 20000, C[2] * SECTOR + 3000];
const on = (dx, dy = 0, dz = 0) => [P[0] + dx * SECTOR, P[1] + dy * SECTOR, P[2] + dz * SECTOR];
// an answer as the worker pool makes it
const answer = (sectors, most = LEAD) => leadJob({ type: 'lead', key: 'k', universe: UNIVERSE, sectors, most }).answer;
const sectorsOf = (list) => Array.from({ length: list.length / 3 }, (_, k) => Array.from(list.subarray(k * 3, k * 3 + 3)));
const total = (ranges) => ranges.reduce((n, r) => n + r[1], 0);
const lit = (book) => Array.from({ length: book.verts }, (_, v) => v).filter((v) => book.look[v * 4 + 3] > 0);
// a book told where the ship is, and one with every sector round it asked for and in
const fresh = () => {
  const book = createStarBook({ reach: REACH, most: LEAD });
  book.centre(P);
  return book;
};
const full = () => {
  const book = fresh();
  book.take(answer(book.next(1e6)));
  return book;
};
const whereOf = (book, v) => [0, 1, 2].map((j) => (book.cell[v * 3 + j] + book.at[v * 3 + j]) * SECTOR);

describe('how far the sky’s stars reach', () => {
  it('is further the better the machine, and a phone’s the least', () => {
    const [low, mid, high, ultra] = ['low', 'mid', 'high', 'ultra'].map((level) => starReach({ level }));
    for (const r of [low, mid, high, ultra]) expect(Number.isInteger(r) && r >= 2).toBe(true);
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThanOrEqual(high);
    expect(high).toBeLessThanOrEqual(ultra);
    expect(starReach({ small: true, level: 'ultra' })).toBe(low);
    expect(starReach({ small: true })).toBe(low);
    expect(starReach()).toBe(mid);
    expect(starReach({ level: 'unheard of' })).toBe(mid);
    expect(Object.isFrozen(STAR_SKY)).toBe(true);
    // (a star hands over to its system’s own speck across the far plane, 0.375 of a sector)
    expect(STAR_SKY.near[0]).toBeLessThan(0.375);
    expect(STAR_SKY.near[1]).toBeGreaterThan(0.375);
    expect(STAR_SKY.edge > 0 && STAR_SKY.edge < 1).toBe(true);
  });
});

describe('the book of the stars held', () => {
  it('is a block of stars a sector, for a cube of sectors round the ship', () => {
    const book = createStarBook({ reach: REACH, most: LEAD });
    expect([book.reach, book.most, book.side, book.blocks, book.verts]).toEqual([REACH, LEAD, SIDE, SIDE ** 3, SIDE ** 3 * LEAD]);
    expect([book.cell.length, book.at.length, book.look.length]).toEqual([book.verts * 3, book.verts * 3, book.verts * 4]);
    for (const a of [book.cell, book.at, book.look]) expect(a).toBeInstanceOf(Float32Array);
    expect(createStarBook({ reach: 4, most: 3 })).toMatchObject({ side: 9, blocks: 729, verts: 2187 });
    // (nothing held, nothing to ask for, no star and no target until it is told where the ship is)
    expect(book.next()).toBeNull();
    expect(book.settled()).toBe(true);
    expect(book.idOf(0)).toBeNull();
    expect(book.seenAt(0, P)).toBeNull();
    expect(book.targets(P)).toEqual([]);
  });

  it('says the ship’s sector changed only when it did', () => {
    const book = createStarBook({ reach: REACH, most: LEAD });
    expect(book.centre(P)).toBe(true);
    expect(book.centre(P)).toBe(false);
    expect(book.centre(on(0.3, 0.1, -0.4))).toBe(false);
    for (const p of [null, [NaN, 0, 0], [0, undefined, 0], [0, 0, Infinity]]) expect(book.centre(p)).toBe(false);
    expect(book.centre(on(1))).toBe(true);
    expect(book.centre(P)).toBe(true);
  });

  it('hands out the sectors to ask for nearest first, each once', () => {
    const book = fresh();
    expect(book.settled()).toBe(false);
    const got = [];
    for (let list = book.next(7); list; list = book.next(7)) {
      expect(list).toBeInstanceOf(Int32Array);
      expect(list.length).toBeLessThanOrEqual(21);
      got.push(...sectorsOf(list));
    }
    expect(got).toHaveLength(book.blocks);
    expect(new Set(got.map((s) => s.join())).size).toBe(book.blocks);
    expect(got[0]).toEqual(C);
    const off = got.map((s) => Math.hypot(s[0] - C[0], s[1] - C[1], s[2] - C[2]));
    for (let i = 1; i < off.length; i++) expect(off[i]).toBeGreaterThanOrEqual(off[i - 1]);
    for (const s of got) for (let j = 0; j < 3; j++) expect(Math.abs(s[j] - C[j])).toBeLessThanOrEqual(REACH);
    // (all asked for: nothing more to hand out, and not settled until they are in)
    expect(book.next()).toBeNull();
    expect(book.settled()).toBe(false);
  });

  it('writes an answer into its sectors’ own blocks, and says which vertices it wrote', () => {
    const book = fresh();
    book.next(1e6);
    const a = answer(new Int32Array([...C, C[0] + 1, C[1], C[2], C[0], C[1] + 1, C[2] + 2]));
    const ranges = book.take(a);
    expect(total(ranges)).toBe(3 * LEAD);
    const wrote = new Set(ranges.flatMap(([first, n]) => Array.from({ length: n }, (_, i) => first + i)));
    expect(wrote.size).toBe(3 * LEAD);
    expect(lit(book).every((v) => wrote.has(v))).toBe(true);
    sectorsOf(a.sectors).forEach((s, k) => {
      for (let i = 0; i < LEAD; i++) {
        const v = book.vertexOf(spaceId(s, i));
        expect(wrote.has(v)).toBe(true);
        expect(Array.from(book.cell.subarray(v * 3, v * 3 + 3))).toEqual(s);
        expect(Array.from(book.at.subarray(v * 3, v * 3 + 3))).toEqual(Array.from(a.at.subarray((k * LEAD + i) * 3, (k * LEAD + i) * 3 + 3)));
        expect(Array.from(book.look.subarray(v * 4, v * 4 + 4))).toEqual(Array.from(a.look.subarray((k * LEAD + i) * 4, (k * LEAD + i) * 4 + 4)));
      }
    });
    // (two sectors side by side are one stretch of the buffer, written as one)
    expect(book.vertexOf(spaceId([C[0] + 1, C[1], C[2]], 0)) - book.vertexOf(spaceId(C, 0))).toBe(LEAD);
    expect(ranges).toContainEqual([book.vertexOf(spaceId(C, 0)), 2 * LEAD]);
    // (an answer for a sector not waited on is let go: the same one twice, or one from outside the cube)
    expect(book.take(a)).toEqual([]);
    expect(book.take(answer(new Int32Array([C[0] + REACH + 1, C[1], C[2]])))).toEqual([]);
    expect(book.take(null)).toEqual([]);
    expect(total(ranges)).toBe(lit(book).length);
  });

  it('holds the Expanse’s own systems: a star’s id is the system’s, there where the star is', () => {
    const book = full();
    expect(book.settled()).toBe(true);
    const held = lit(book);
    expect(held.length).toBeGreaterThan(0.9 * (SIDE ** 3 - SIDE ** 2) * LEAD);
    for (const v of held) expect(book.vertexOf(book.idOf(v))).toBe(v);
    for (let k = 0; k < held.length; k += 41) {
      const v = held[k];
      const id = book.idOf(v);
      const system = leadSystem(UNIVERSE, id);
      expect(system.id).toBe(id);
      const where = whereOf(book, v);
      for (let j = 0; j < 3; j++) expect(where[j]).toBeCloseTo(system.at[j], 1);
      // (and its light and its tint are that system’s star’s)
      expect(book.look[v * 4 + 3]).toBeCloseTo(starLight(system.star), 5);
      starTint(system.star.color).forEach((c, j) => expect(book.look[v * 4 + j]).toBeCloseTo(c, 5));
    }
    for (const id of ['', 'E:10,-7,1', 'E:10,-7,1:w3', 'E:10,-7,1:0:2', `E:10,-7,1:${LEAD}`, `E:${C[0] + REACH + 1},-7,1:0`, 'G:0,0,1', null]) expect(book.vertexOf(id)).toBe(-1);
  });

  it('has no star from the middle layer: the old flat chart’s are a line of lights, not a sky', () => {
    const book = full();
    let blocks = 0;
    for (let b = 0; b < book.blocks; b++) {
      if (book.cell[b * LEAD * 3 + 1] !== 0) continue;
      blocks++;
      for (let v = b * LEAD; v < (b + 1) * LEAD; v++) {
        expect(book.look[v * 4 + 3]).toBe(0);
        expect(book.idOf(v)).toBeNull();
        expect(book.seenAt(v, P)).toBeNull();
      }
    }
    expect(blocks).toBe(SIDE ** 2);
    expect(book.vertexOf(spaceId([C[0], 0, C[2]], 0))).toBe(-1);
    for (const t of book.targets(P, { least: 0 })) expect(parseSpaceId(t.id).sy).not.toBe(0);
  });

  it('asks again only for the blocks that fell behind as the ship crosses into a sector', () => {
    const book = full();
    const before = { cell: book.cell.slice(), at: book.at.slice(), look: book.look.slice() };
    const stays = spaceId([C[0] + REACH, C[1], C[2]], 0);
    const goes = spaceId([C[0] - REACH, C[1], C[2]], 0);
    const [v, gone] = [book.vertexOf(stays), book.vertexOf(goes)];
    expect(Math.min(v, gone)).toBeGreaterThanOrEqual(0);
    expect(book.centre(on(1))).toBe(true);
    expect(book.settled()).toBe(false);
    const asked = book.next(1e6);
    expect(asked.length / 3).toBe(SIDE ** 2);
    for (const s of sectorsOf(asked)) expect(s[0]).toBe(C[0] + 1 + REACH);
    expect(book.next()).toBeNull();
    // (nothing is moved and nothing rubbed out: what a block held is still there until its answer comes)
    for (const name of ['cell', 'at', 'look']) expect(Array.from(book[name])).toEqual(Array.from(before[name]));
    expect(book.vertexOf(stays)).toBe(v);
    expect(book.vertexOf(goes)).toBe(-1);
    // (an answer that set out before the crossing, for a sector since left behind, is let go)
    expect(book.take(answer(new Int32Array([C[0] - REACH, C[1], C[2]])))).toEqual([]);
    const ranges = book.take(answer(asked));
    expect(total(ranges)).toBe(SIDE ** 2 * LEAD);
    expect(ranges.some(([first, n]) => gone >= first && gone < first + n)).toBe(true);
    expect(book.settled()).toBe(true);
    expect(book.idOf(gone)).toBe(spaceId([C[0] + 1 + REACH, C[1], C[2]], 0));
  });

  it('keeps waiting on what was asked for before a crossing, and asks for none of it twice', () => {
    const book = fresh();
    const first = book.next(1e6);
    book.centre(on(0, 0, -1));
    const second = book.next(1e6);
    expect(second.length / 3).toBe(SIDE ** 2);
    expect(book.settled()).toBe(false);
    expect(total(book.take(answer(first)))).toBe((SIDE ** 3 - SIDE ** 2) * LEAD);
    expect(book.settled()).toBe(false);
    book.take(answer(second));
    expect(book.settled()).toBe(true);
  });

  it('puts back the sectors of an ask that came back empty, to be asked for again', () => {
    const book = fresh();
    const first = book.next(5);
    book.lost(first);
    const rest = [];
    for (let list = book.next(40); list; list = book.next(40)) rest.push(...sectorsOf(list));
    expect(rest).toHaveLength(book.blocks);
    // (each still once, the ones that came back empty among them)
    expect(new Set(rest.map((s) => s.join())).size).toBe(book.blocks);
    for (const s of sectorsOf(first)) expect(rest).toContainEqual(s);
    book.lost(first.subarray(0, 3));
    expect(sectorsOf(book.next())).toEqual(sectorsOf(first.subarray(0, 3)));
    // (a sector not waited on is not put back)
    book.lost(new Int32Array([C[0] + 40, C[1], C[2]]));
    book.lost(null);
    expect(book.next()).toBeNull();
    book.take(answer(new Int32Array(rest.flat())));
    book.lost(first);
    expect([book.next(), book.settled()]).toEqual([null, true]);
  });

  it('asks for the nearest first still after an ask came back empty', () => {
    const book = fresh();
    const first = book.next(5);
    // (no pool yet: the ask is put back, and the ship's own sector is not sent behind the far ones)
    book.lost(first);
    expect(sectorsOf(book.next(5))).toEqual(sectorsOf(first));
  });
});

describe('a held star, from a place', () => {
  const book = full();
  const far = book.far;
  // a star and a place `d` sectors from it, along x; and where it is neither too near nor too far to be whole
  const v = lit(book)[0];
  const from = (d, up = 0) => whereOf(book, v).map((c, j) => c - [d, up, 0][j] * SECTOR);
  const [lo, hi] = [STAR_SKY.near[1], far * STAR_SKY.edge];

  it('is as bright and as big as its light arriving makes it, the way to it its way on the sky', () => {
    // (never further than the book is whole to: the ship may be at its sector’s edge)
    expect(far > 0 && far <= REACH - 0.5).toBe(true);
    expect(hi).toBeGreaterThan(lo);
    const lum = book.look[v * 4 + 3];
    for (const d of [lo, lo + (hi - lo) / 3, lo + (2 * (hi - lo)) / 3, hi]) {
      const seen = book.seenAt(v, from(d));
      const want = starSeen(starStops(lum, seen.dist, STAR_SKY.light));
      expect(seen.dist).toBeCloseTo(d, 5);
      expect(seen.bright).toBeCloseTo(want.bright, 6);
      expect([seen.size, seen.big]).toEqual([want.size, want.big]);
      expect(seen.dir[0]).toBeCloseTo(1, 9);
      expect(Math.hypot(...seen.dir)).toBeCloseTo(1, 9);
    }
    const s = book.seenAt(v, from(0.3, -0.4));
    expect([s.dir[0], s.dir[1], s.dist].map((n) => +n.toFixed(5))).toEqual([0.6, -0.8, 0.5]);
  });

  it('fades to nought where its system’s own speck takes over, and at the end of the reach', () => {
    for (const d of [0, 0.1, STAR_SKY.near[0] - 0.01, far + 0.01, far + 3]) expect(book.seenAt(v, from(d)).bright).toBe(0);
    const mid = (STAR_SKY.near[0] + STAR_SKY.near[1]) / 2;
    const half = book.seenAt(v, from(mid));
    expect(half.bright).toBeCloseTo(starSeen(starStops(book.look[v * 4 + 3], mid, STAR_SKY.light)).bright / 2, 3);
    let was = book.seenAt(v, from(hi)).bright;
    expect(was).toBeGreaterThan(0);
    for (let i = 1; i <= 10; i++) {
      const now = book.seenAt(v, from(hi + ((far + 0.001 - hi) * i) / 10)).bright;
      expect(now).toBeLessThan(was);
      was = now;
    }
  });

  it('is a target when it is bright enough to put the nose on, where it is on the map', () => {
    const least = 0.3;
    const want = lit(book).filter((i) => book.seenAt(i, P).bright >= least);
    const got = book.targets(P, { least });
    expect(want.length).toBeGreaterThan(3);
    expect(got.map((t) => t.id)).toEqual(want.map((i) => book.idOf(i)));
    got.forEach((t, k) => {
      expect(Object.keys(t).sort()).toEqual(['at', 'gen', 'id', 'seen', 'sky']);
      expect([t.gen, t.sky]).toEqual([true, true]);
      expect(t.seen).toBe(book.seenAt(want[k], P).bright);
      expect(t.seen).toBeGreaterThanOrEqual(least);
      expect(t.at).toEqual(whereOf(book, want[k]));
    });
    expect(book.targets(P, { least: 0.9 }).length).toBeLessThan(want.length);
    // (more than are wanted: the brightest of them, not the first held)
    const top = [...want].sort((a, b) => book.seenAt(b, P).bright - book.seenAt(a, P).bright).slice(0, 2);
    const two = book.targets(P, { least, max: 2 });
    expect(two).toHaveLength(2);
    expect(two.map((t) => t.seen)).toEqual(top.map((i) => book.seenAt(i, P).bright));
    // (none said: bright enough is the sky's own number)
    expect(book.targets(P).every((t) => t.seen >= STAR_SKY.aim)).toBe(true);
    // (the list is kept and written over: read it before asking again)
    expect(book.targets(P, { least })).toBe(got);
    expect(got).toHaveLength(want.length);
  });
});
