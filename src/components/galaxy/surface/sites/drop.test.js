// The drop worlds (drop.js) held to what their own lines say: a pond that is
// a pond, a beach on the shore, collectors over lava, a crater with a rim, a
// city's own buildings off its streets and off each other, and on every one
// of them more than one kind of thing to do. Pure: the sites as siteOf makes
// them, and the height the walker stands on (validity.js).
import { describe, it, expect } from 'vitest';
import { siteOf } from './index';
import { heightFor, standable } from './validity';
import FOOT from './footprints.json';
import KESSEL from '../../../../data/bf2017/maps/kessel.json';

const ROAMS = ['felucia', 'sullust', 'pillio', 'vardos', 'fondor'];
const site = Object.fromEntries([...ROAMS, 'kessel'].map((id) => [id, siteOf(id)]));
const ground = Object.fromEntries(ROAMS.map((id) => [id, heightFor(site[id])]));
const place = (id, name) => site[id].places.find((p) => p.id === name);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// the share of a ring's ground (r0…r1 round `at`) that `test` holds for
const share = (h, at, r0, r1, test) => {
  let yes = 0;
  let all = 0;
  for (let r = r0; r <= r1; r += (r1 - r0) / 6 || 1)
    for (let a = 0; a < 24; a++) {
      all++;
      if (test(h(at[0] + Math.cos((a / 24) * Math.PI * 2) * r, at[1] + Math.sin((a / 24) * Math.PI * 2) * r))) yes++;
    }
  return yes / all;
};
// a building's box, as the placer makes it solid: its footprint (footprints.json) scaled and turned
const boxOf = (t) => {
  const f = FOOT[t.kind];
  return f ? { at: t.at, hw: (f[0] / 2) * (t.scale ?? 1), hd: (f[1] / 2) * (t.scale ?? 1), yaw: t.yaw ?? 0 } : null;
};
const corners = (b) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [b.at[0] + i * b.hw * Math.cos(b.yaw) + j * b.hd * Math.sin(b.yaw), b.at[1] - i * b.hw * Math.sin(b.yaw) + j * b.hd * Math.cos(b.yaw)]);
// (the separating axes of two turned boxes: apart on any one of the four is apart)
const apart = (a, b) => {
  const [ca, cb] = [corners(a), corners(b)];
  return [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2].some((w) => {
    const on = (c) => c.map(([x, z]) => x * Math.cos(w) - z * Math.sin(w));
    const [pa, pb] = [on(ca), on(cb)];
    return Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa);
  });
};
const inBox = (b, [x, z], pad = 0) => {
  const [dx, dz] = [x - b.at[0], z - b.at[1]];
  return Math.abs(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) < b.hw + pad && Math.abs(dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) < b.hd + pad;
};
// every box a world's buildings stand on: its places' own, and its cities' rows
const boxesOf = (s) => [...s.places.flatMap((p) => p.things), ...s.scatter.filter((r) => r.items && FOOT[r.kind]).flatMap((r) => r.items.map((it) => ({ kind: r.kind, ...it })))].map(boxOf).filter(Boolean);
// where a quest sends you on foot or on a ride: its steps' own spots, each with how near counts as there
const spotsOf = (q) => q.steps.flatMap((st) => [st.at, ...(st.spots ?? []), ...(st.gates ?? [])].filter(Boolean).map((at) => ({ at, r: st.type === 'collect' ? 1 : (st.r ?? 1) })));

describe('the drop worlds', () => {
  it('Kessel’s people and its quests’ spots stand on the game’s own spawn points', () => {
    // (the pack's frame: a spawn's x, its z + 53, drop.js's head; within a stride of one)
    const spawns = KESSEL.rows.spawns.map((sp) => [sp.at[0], sp.at[2] + 53]);
    const onSpawn = (at) => spawns.some((sp) => dist(sp, at) < 1.5);
    const s = site.kessel;
    for (const a of s.life) expect(onSpawn(a.at), `${a.name} at [${a.at}]`).toBe(true);
    for (const q of s.quests) {
      for (const { at } of spotsOf(q)) expect(onSpawn(at), `${q.id} [${at}]`).toBe(true);
      for (const sp of q.steps.flatMap((st) => [].concat(st.spawn ?? []))) expect(onSpawn(sp.at), `${q.id}’s ${sp.tag}`).toBe(true);
    }
    expect(s.quests.length).toBeGreaterThanOrEqual(2);
    expect(new Set(s.quests.map((q) => q.steps.map((st) => st.type).join('>'))).size).toBeGreaterThanOrEqual(2);
  });

  it.each(ROAMS)('%s has more than one thing to do, and not the same thing twice', (id) => {
    const quests = site[id].quests;
    expect(quests.length).toBeGreaterThanOrEqual(2);
    const shapes = new Set(quests.map((q) => q.steps.map((st) => st.type).join('>')));
    expect(shapes.size).toBeGreaterThanOrEqual(2);
    // (and each has someone there to give it)
    for (const q of quests) expect(site[id].life.some((a) => a.id === q.giver && [].concat(a.quest).includes(q.id)), q.id).toBe(true);
  });

  it.each(ROAMS)('%s sends you nowhere you can’t stand, and into no building', (id) => {
    const s = site[id];
    const boxes = boxesOf(s);
    for (const q of s.quests)
      for (const { at, r } of spotsOf(q)) {
        // (wading counts: Pillio's buoys are out in the shallows on purpose)
        expect(standable(s, at, { wade: 1.6 }), `${q.id} [${at}]`).toBe(true);
        // (a spot you only have to come within r of may lie in a wall, so long as its ring comes out of it)
        expect(boxes.some((b) => inBox(b, at, 2 - r)), `${q.id} [${at}] is inside a building`).toBe(false);
      }
    // (a race's ride is parked where the giver is: you are not sent across the world to find it)
    for (const q of s.quests)
      for (const st of q.steps.filter((x) => x.type === 'ride')) {
        const giver = s.life.find((a) => a.id === q.giver);
        expect(s.rides.some((r) => r.kind === st.kind && dist(r.at, giver.at) < 30), q.id).toBe(true);
      }
  });

  it.each(ROAMS)('%s stands what it builds on dry ground', (id) => {
    const s = site[id];
    if (!s.water) return;
    for (const p of s.places)
      for (const t of p.things) {
        // (afloat, or under the surface by design: the pond's own sarlacc, the crater's spout)
        if (t.abs || t.kind === 'sarlacc' || t.kind === 'lavaspout') continue;
        expect(standable(s, t.at), `${p.id}: ${t.kind} at [${t.at.map(Math.round)}]`).toBe(true);
      }
    for (const a of s.life.filter((l) => l.at && l.still)) expect(standable(s, a.at), a.name).toBe(true);
    for (const r of s.rides) expect(standable(s, r.at), r.kind).toBe(true);
  });

  it('Felucia’s sarlacc is in a pond, and the pond is the only water', () => {
    const [s, h] = [site.felucia, ground.felucia];
    const pond = place('felucia', 'pond');
    // (deep enough to hide its maw, shallow enough that its beak and arms stand out: the prop's beak is 1.26 m at this scale)
    const depth = s.water.level - h(...pond.at);
    expect(depth).toBeGreaterThan(0.6);
    expect(depth).toBeLessThan(1.6);
    expect(standable(s, s.land.at)).toBe(true);
    for (const p of s.places.filter((q) => q.id !== 'pond')) expect(standable(s, p.at), p.id).toBe(true);
    expect(share(h, [0, 0], 20, 420, (y) => y < s.water.level)).toBeLessThan(0.04);
  });

  it('Felucia’s fungi are the size of houses', () => {
    const rows = site.felucia.scatter.filter((r) => r.kind === 'fungus');
    // (a cluster's tallest stalk is half its scale in metres: props/forest.js's fungusParts)
    expect(Math.max(...rows.map((r) => r.scale[1])) / 2).toBeGreaterThanOrEqual(6);
    expect(new Set(rows.map((r) => r.opts.cap)).size).toBeGreaterThanOrEqual(3);
  });

  it('Sullust’s collectors stand on a pad with lava round it', () => {
    const [s, h] = [site.sullust, ground.sullust];
    const pad = place('sullust', 'collector');
    for (const t of pad.things.filter((x) => x.kind === 'lavacollector')) {
      expect(h(...t.at)).toBeGreaterThan(s.water.level + 2);
      // (lava within the reach of its arm, 16 m)
      expect(share(h, t.at, 10, 22, (y) => y < s.water.level)).toBeGreaterThan(0.15);
    }
  });

  it('Sullust’s crater has a rim to stand on and lava in its bowl', () => {
    const [s, h] = [site.sullust, ground.sullust];
    const crater = place('sullust', 'crater');
    expect(h(...crater.at)).toBeLessThan(s.water.level - 1);
    // (the rim, where the scout's quest sends you, well over the plain and the lava)
    const rim = s.quests.find((q) => q.id === 'heat').steps[0].at;
    expect(h(...rim)).toBeGreaterThan(s.water.level + 9);
    expect(dist(rim, crater.at)).toBeLessThan(crater.r);
    // (and a bowl you can walk back out of: no steeper than the walker climbs, walker.js's WALK.steep)
    for (let d = 14; d < 40; d += 2) expect(Math.abs(h(rim[0] - d - 2, rim[1]) - h(rim[0] - d, rim[1])) / 2, `the bowl ${d} m in`).toBeLessThan(0.6);
  });

  it('Pillio is islands in a sea, its beach on the shore and its boats afloat', () => {
    const [s, h] = [site.pillio, ground.pillio];
    const sea = (y) => y < s.water.level;
    expect(share(h, [0, 0], 420, 470, sea)).toBeGreaterThan(0.85);
    const beach = place('pillio', 'beach');
    // (sand, not grass: under the palette's grass line; and the sea within a stone's throw)
    expect(h(...beach.at)).toBeLessThan(s.ground.palette.hHigh - 3);
    expect(share(h, beach.at, 20, 40, sea)).toBeGreaterThan(0);
    const boats = place('pillio', 'cove').things.filter((t) => t.kind === 'keelboat');
    expect(boats.length).toBeGreaterThanOrEqual(2);
    for (const b of boats) expect(h(...b.at), `a boat at [${b.at}]`).toBeLessThan(s.water.level - 0.8);
    const buoys = s.scatter.find((r) => r.kind === 'buoy');
    for (const b of buoys.items) expect(h(...b.at)).toBeLessThan(s.water.level - 0.3);
  });

  it.each(['vardos', 'fondor'])('%s’ own buildings stand in their blocks: off each other, off the houses and off the streets', (id) => {
    const s = site[id];
    const city = s.places.find((p) => p.city);
    const own = city.things.map(boxOf).filter(Boolean);
    const rows = s.scatter.filter((r) => r.items && FOOT[r.kind] && r.kind !== 'lamp').flatMap((r) => r.items.map((it) => boxOf({ kind: r.kind, ...it })));
    for (const [i, a] of own.entries()) {
      for (const b of own.slice(i + 1)) expect(apart(a, b), `[${a.at}] and [${b.at}]`).toBe(true);
      for (const b of rows) expect(apart(a, b), `[${a.at}] and a house at [${b.at.map(Math.round)}]`).toBe(true);
    }
    // (a street is a box as wide as it is paved; the landmark on the plaza stands where the streets end, which is its to stand on)
    const plaza = s.paving.find((p) => p.at && p.r);
    for (const a of own.filter((b) => dist(b.at, plaza.at) > plaza.r))
      for (const st of s.paving.filter((p) => p.a)) {
        const mid = [(st.a[0] + st.b[0]) / 2, (st.a[1] + st.b[1]) / 2];
        const street = { at: mid, hw: dist(st.a, st.b) / 2, hd: st.w / 2, yaw: -Math.atan2(st.b[1] - st.a[1], st.b[0] - st.a[0]) };
        expect(apart(a, street), `[${a.at}] on the street from [${st.a.map(Math.round)}]`).toBe(true);
      }
  });
});
