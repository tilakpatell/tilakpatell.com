import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { SECTOR, parseSpaceId } from '../../../lib/space/address';
import { STAR_FRAG } from '../../../lib/three/starLook';
import { leadJob } from '../../expanse/gen/job';
import { LEAD, UNIVERSE, leadSystem } from '../../expanse/shared/gen';
import { STAR_VERT, SWEEP_SLICE, createStarField, starCount } from './starField';
import { STAR_SKY, starReach } from './stars';

const C = [10, 3, -7];
const P = [C[0] * SECTOR + 1000, C[1] * SECTOR - 20000, C[2] * SECTOR + 3000];
// the Expanse’s own asker, as far as the field knows it: an answer in a moment, so many sectors an ask
// (an answer is made once and kept: the same sectors asked for again are the same stars)
const made = new Map();
const lead = (msg) => {
  const key = msg.sectors.join();
  if (!made.has(key)) made.set(key, leadJob({ ...msg, type: 'lead' }).answer);
  return Promise.resolve(made.get(key));
};
const ALL = 1e6;
const asker = (chunk = ALL, answer = lead) => Object.assign(vi.fn(answer), { chunk });
const tick = () => new Promise((done) => setTimeout(done, 0));
const field = (ask = null) => createStarField({ small: true, ask });
const sectorsOf = (msg) => Array.from({ length: msg.sectors.length / 3 }, (_, k) => msg.sectors.subarray(k * 3, k * 3 + 3).join());
// fly on the spot until every star asked for is in
async function fill(f, point = P) {
  for (let i = 0; i < 40; i++) {
    f.setPlace(point);
    await tick();
    if (f.settled()) break;
  }
  return f;
}

describe('the star field', () => {
  it('is one draw of the book: a block of stars for every sector the tier reaches', () => {
    for (const tier of [{ level: 'low' }, { level: 'mid' }, { level: 'high' }, { level: 'ultra' }, { small: true, level: 'ultra' }, {}, undefined]) expect(starCount(tier)).toBe((2 * starReach(tier) + 1) ** 3 * LEAD);
    expect(starCount({ small: true, level: 'ultra' })).toBe(starCount({ level: 'low' }));
    expect(starCount({ level: 'low' })).toBeLessThan(starCount({ level: 'ultra' }));
    const f = field();
    expect(f.points).toBeInstanceOf(THREE.Points);
    expect(f.count).toBe(starCount({ small: true }));
    expect([f.book.reach, f.book.most, f.book.verts]).toEqual([starReach({ small: true }), LEAD, f.count]);
    const a = f.points.geometry.attributes;
    expect(Object.keys(a).sort()).toEqual(['aCell', 'aLook', 'position']);
    expect(a.position.array).toBe(f.book.at);
    expect(a.aCell.array).toBe(f.book.cell);
    expect(a.aLook.array).toBe(f.book.look);
    expect([a.position.itemSize, a.aCell.itemSize, a.aLook.itemSize, a.position.count]).toEqual([3, 3, 4, f.count]);
    for (const attr of Object.values(a)) expect(attr.usage).toBe(THREE.DynamicDrawUsage);
    f.dispose();
  });

  it('rides over the band and under everything else, its light added, never culled', () => {
    const f = field();
    const m = f.points.material;
    // (never culled: its points are not where its buffer says)
    expect(f.points.renderOrder).toBe(-19);
    expect(f.points.frustumCulled).toBe(false);
    expect(m.name).toBe('sky.stars');
    expect(m.blending).toBe(THREE.AdditiveBlending);
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.depthTest).toBe(true);
    expect(m.vertexShader).toBe(STAR_VERT);
    expect(m.fragmentShader).toBe(STAR_FRAG);
    f.dispose();
  });

  it('draws with the numbers the book is tested with, every one a float in the GLSL', () => {
    const f = field();
    const d = f.points.material.defines;
    expect(Number(d.STAR_LIGHT)).toBe(STAR_SKY.light);
    expect([Number(d.STAR_NEAR0), Number(d.STAR_NEAR1)]).toEqual([...STAR_SKY.near]);
    expect([Number(d.STAR_FAR0), Number(d.STAR_FAR1)]).toEqual([f.book.far * STAR_SKY.edge, f.book.far]);
    // (just inside the band’s sphere)
    expect(Number(d.STAR_R)).toBeGreaterThan(5000);
    expect(Number(d.STAR_R)).toBeLessThan(5200);
    for (const v of Object.values(d)) expect(String(v)).toMatch(/^\d+\.\d+$/);
    const src = STAR_VERT + STAR_FRAG;
    for (const name of new Set(src.match(/\bSTAR_[A-Z0-9_]+\b/g))) expect(d).toHaveProperty(name);
    for (const name of Object.keys(d)) expect(src).toContain(name);
    for (const name of ['uDpr', 'uTime', 'uLive', 'uFocus', 'uCamCell', 'uCamOff']) {
      expect(f.points.material.uniforms).toHaveProperty(name);
      expect(STAR_VERT).toMatch(new RegExp(`uniform \\w+ ${name};`));
    }
    // (whole sectors from whole sectors first; the book’s own sums for the light and the fade)
    expect(STAR_VERT).toContain('(aCell - uCamCell) + (position - uCamOff)');
    expect(STAR_VERT).toContain('log2(max(aLook.w * STAR_LIGHT / (d * d), 1e-4))');
    expect(STAR_VERT).toContain('(1.0 - smoothstep(STAR_FAR0, STAR_FAR1, d)) * smoothstep(STAR_NEAR0, STAR_NEAR1, d)');
    expect(STAR_VERT).toContain('max(1.0, vWant)');
    for (const s of [STAR_VERT, STAR_FRAG]) expect(reservedIn(s)).toEqual([]);
    f.dispose();
  });

  it('is told the place as a sector and a small remainder, however far out the ship is', () => {
    const f = field();
    const u = f.points.material.uniforms;
    for (const p of [P, [5e9 + 1234, -3e9 - 77, 7e8 + 59999], [-59999, 60001, 0]]) {
      f.setPlace(p);
      const cell = u.uCamCell.value.toArray();
      const off = u.uCamOff.value.toArray();
      for (let j = 0; j < 3; j++) {
        expect(Number.isInteger(cell[j])).toBe(true);
        expect(Math.abs(off[j])).toBeLessThanOrEqual(0.5);
        expect((cell[j] + off[j]) * SECTOR).toBeCloseTo(p[j], 3);
      }
    }
    expect(u.uCamCell.value.toArray()).toEqual([0, 1, 0]);
    f.setPlace([5e9 + 1234, 0, 0]);
    expect(u.uCamCell.value.x).toBe(41667);
    expect(u.uCamOff.value.x).toBeCloseTo((5e9 + 1234) / SECTOR - 41667, 9);
    // (no place at all moves nothing)
    f.setPlace([NaN, 0, 0]);
    f.setPlace(null);
    expect(u.uCamCell.value.x).toBe(41667);
    f.setRatio(0.75);
    expect(u.uDpr.value).toBe(0.75);
    f.setTime(12.5);
    expect([u.uTime.value, u.uLive.value]).toEqual([12.5, 1]);
    f.setTime(13, false);
    expect([u.uTime.value, u.uLive.value]).toEqual([13, 0]);
    // (and with no one to ask, it asks for nothing and holds nothing)
    expect(f.settled()).toBe(false);
    expect(f.version()).toBe(0);
    f.dispose();
  });

  it('asks for its stars a chunk at a time, the next when the last is in', async () => {
    const ask = asker(200);
    const f = field(ask);
    const a = f.points.geometry.attributes;
    const ranged = vi.spyOn(a.aLook, 'addUpdateRange');
    f.setPlace(P);
    f.setPlace(P);
    expect(ask).toHaveBeenCalledTimes(1);
    const msg = ask.mock.calls[0][0];
    expect(msg).toMatchObject({ universe: UNIVERSE, most: LEAD });
    expect(typeof msg.key).toBe('string');
    expect(msg.sectors).toBeInstanceOf(Int32Array);
    expect(msg.sectors.length).toBe(200 * 3);
    // (nearest first: the ship’s own sector leads)
    expect(Array.from(msg.sectors.subarray(0, 3))).toEqual(C);
    expect([f.version(), f.settled(), a.aLook.version]).toEqual([0, false, 0]);
    await tick();
    // (in: written into the buffers as one coalesced min–max range per attribute)
    expect(f.version()).toBe(1);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ranged).toHaveBeenCalledTimes(1);
    expect(ranged.mock.calls[0][1]).toBeGreaterThanOrEqual(200 * LEAD * 4);
    expect(ranged.mock.calls[0][1]).toBeLessThanOrEqual(f.count * 4);
    for (const attr of Object.values(a)) {
      expect(attr.version).toBe(1);
      expect(attr.updateRanges).toHaveLength(1);
      expect(attr.updateRanges[0].count).toBeGreaterThanOrEqual(200 * LEAD * attr.itemSize);
      expect(attr.updateRanges[0].count).toBeLessThanOrEqual(f.count * attr.itemSize);
    }
    expect(f.settled()).toBe(false);
    f.setPlace(P);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1][0].key).not.toBe(msg.key);
    await fill(f);
    expect(f.settled()).toBe(true);
    expect(ask).toHaveBeenCalledTimes(Math.ceil(f.book.blocks / 200));
    expect(f.version()).toBe(ask.mock.calls.length);
    const asked = ask.mock.calls.flatMap(([m]) => sectorsOf(m));
    expect(new Set(asked).size).toBe(f.book.blocks);
    expect(asked).toHaveLength(f.book.blocks);
    // (settled: flying on the spot asks for no more)
    f.setPlace(P);
    expect(ask).toHaveBeenCalledTimes(Math.ceil(f.book.blocks / 200));
    f.dispose();
  });

  it('holds real systems once they are in, and asks only for a sector’s face as the ship crosses', async () => {
    const ask = asker();
    const f = await fill(field(ask));
    expect(ask).toHaveBeenCalledTimes(1);
    const targets = f.targets(P, { least: 0.3 });
    expect(targets.length).toBeGreaterThan(3);
    for (const t of targets.slice(0, 5)) {
      expect(t).toMatchObject({ gen: true, sky: true });
      const system = leadSystem(UNIVERSE, t.id);
      for (let j = 0; j < 3; j++) expect(t.at[j]).toBeCloseTo(system.at[j], 1);
    }
    f.setPlace([P[0], P[1], P[2] + SECTOR]);
    expect(ask).toHaveBeenCalledTimes(2);
    const { sectors } = ask.mock.calls[1][0];
    expect(sectors.length / 3).toBe(f.book.side ** 2);
    for (let k = 2; k < sectors.length; k += 3) expect(sectors[k]).toBe(C[2] + 1 + f.book.reach);
    expect(f.settled()).toBe(false);
    await tick();
    expect(f.settled()).toBe(true);
    // (a jump’s far end, while its tunnel plays: seen from here, asked for there)
    f.setPlace(P, [P[0] + 50 * SECTOR, P[1], P[2]]);
    expect(f.points.material.uniforms.uCamCell.value.toArray()).toEqual(C);
    expect(Array.from(ask.mock.calls[2][0].sectors.subarray(0, 3))).toEqual([C[0] + 50, C[1], C[2]]);
    f.dispose();
  });

  it('asks again for what came back empty: no pool yet, or an ask that failed', async () => {
    const empty = [() => null, () => Promise.resolve(null), () => Promise.reject(new Error('the worker fell over'))];
    const ask = asker(ALL, (msg) => (empty.length ? empty.shift()() : lead(msg)));
    const f = field(ask);
    for (let n = 1; n <= 4; n++) {
      f.setPlace(P);
      expect(ask).toHaveBeenCalledTimes(n);
      expect(f.settled()).toBe(false);
      // (the same sectors each time: none was lost, none asked for twice)
      expect(sectorsOf(ask.mock.calls[n - 1][0]).sort()).toEqual(sectorsOf(ask.mock.calls[0][0]).sort());
      await tick();
      expect(f.version()).toBe(n < 4 ? 0 : 1);
    }
    expect(f.settled()).toBe(true);
    f.dispose();
  });

  it('marks the star the nose is on by its place in the buffer, and finds it again when its stars arrive', async () => {
    const f = await fill(field(asker()));
    const u = f.points.material.uniforms;
    expect(u.uFocus.value).toBe(-1);
    const [first, second] = f.targets(P, { least: 0.3 }).map((t) => t.id);
    f.focus(first);
    expect(u.uFocus.value).toBe(f.book.vertexOf(first));
    expect(u.uFocus.value).toBeGreaterThanOrEqual(0);
    f.focus(second);
    expect(u.uFocus.value).toBe(f.book.vertexOf(second));
    for (const id of ['E:999,999,9:0', 'G:home', 'not a place']) {
      f.focus(id);
      expect(u.uFocus.value).toBe(-1);
    }
    f.focus(first);
    f.focus(null);
    expect(u.uFocus.value).toBe(-1);
    // (aimed at before its sector is in: marked when it comes)
    const g = field(asker());
    g.focus(first);
    expect(g.points.material.uniforms.uFocus.value).toBe(-1);
    await fill(g);
    expect(g.points.material.uniforms.uFocus.value).toBe(g.book.vertexOf(first));
    expect(parseSpaceId(first).system).toBe(g.points.material.uniforms.uFocus.value % LEAD);
    f.dispose();
    g.dispose();
  });

  it('says a star’s tint, as the book holds it, for the twinkle over one highlighted (./twinkle.js)', async () => {
    const f = await fill(field(asker()));
    const [id] = f.targets(P, { least: 0.3 }).map((t) => t.id);
    const v = f.book.vertexOf(id);
    expect(f.tintOf(id)).toEqual(Array.from(f.book.look.subarray(v * 4, v * 4 + 3)));
    expect(Math.max(...f.tintOf(id))).toBeCloseTo(1); // (starSky.js's starTint: its brightest channel at one)
    for (const none of ['E:999,999,9:0', null, undefined]) expect(f.tintOf(none)).toBe(null);
    f.dispose();
    expect(f.tintOf(id)).toBe(null);
  });

  // (scene.js hands the sky its hook before the Maw's eating it reads is made: it is read only on a step)
  it('asks nothing of a gone star’s test when it is given, only once it steps', async () => {
    const f = await fill(field(asker()));
    const test = vi.fn(() => false);
    f.setOut(test);
    expect(test).not.toHaveBeenCalled();
    f.stepOut(0.016);
    expect(test).toHaveBeenCalled();
    expect(test.mock.calls.length).toBeLessThanOrEqual(SWEEP_SLICE);
    f.dispose();
  });

  it('puts out a gone star’s light (blown, or torn up by the Maw), asked where it is, and gives it back', async () => {
    const f = await fill(field(asker()));
    const [id] = f.targets(P, { least: 0.3 }).map((t) => t.id);
    const v = f.book.vertexOf(id);
    const light = f.book.look[v * 4 + 3];
    expect(light).toBeGreaterThan(0);
    const asked = [];
    let out = new Set([id]);
    f.setOut((sys) => (sys.id === id && asked.push([...sys.at]), out.has(sys.id)));
    const was = f.version();
    const maxSlices = Math.ceil(f.count / SWEEP_SLICE);
    for (let i = 0; i < maxSlices && f.book.look[v * 4 + 3] !== 0; i++) f.stepOut(i === 0 ? 0.016 : 1.01);
    expect(f.book.look[v * 4 + 3]).toBe(0);
    expect(f.targets(P, { least: 0.3 }).map((t) => t.id)).not.toContain(id);
    expect(f.version()).not.toBe(was); // (the aim's list is made again)
    // (asked with where the star is, in the map's units: the system's own place)
    const want = leadSystem(UNIVERSE, id).at;
    for (let j = 0; j < 3; j++) expect(asked[0][j]).toBeCloseTo(want[j], -1);
    // (looked at again only a second on)
    out = new Set();
    f.stepOut(0.5);
    expect(f.book.look[v * 4 + 3]).toBe(0);
    f.stepOut(0.6);
    expect(f.book.look[v * 4 + 3]).toBe(light);
    // (none asked: every star as it is)
    f.setOut(null);
    f.stepOut(5);
    expect(f.book.look[v * 4 + 3]).toBe(light);
    f.dispose();
  });

  it('does nothing once disposed, and can be disposed twice', async () => {
    const ask = asker(100);
    const f = field(ask);
    const spies = [vi.spyOn(f.points.geometry, 'dispose'), vi.spyOn(f.points.material, 'dispose')];
    f.setPlace(P);
    f.dispose();
    f.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    // (the ask that was out comes back to nothing, and no more are sent)
    await tick();
    expect(f.version()).toBe(0);
    f.setPlace([P[0] + 3 * SECTOR, P[1], P[2]]);
    await tick();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(f.points.material.uniforms.uCamCell.value.toArray()).toEqual(C);
    expect(f.targets(P)).toEqual([]);
    expect(f.settled()).toBe(true);
  });
});
