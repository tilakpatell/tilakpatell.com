// The shows' worlds as they are played (sites/shows.js): what the audit of
// 2026-12-06 found wrong and put right, held so it stays right.
import { describe, expect, it } from 'vitest';
import { siteOf } from './index';
import { heightFor, namedTwice, spawnProblems, standable } from './validity';
import { RIDES } from '../rides';
import FOOT from './footprints.json';

const IDS = ['corellia', 'tython', 'arvala', 'trask', 'corvus', 'morak', 'plazir', 'seatos'];
const site = Object.fromEntries(IDS.map((id) => [id, siteOf(id)]));
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// a point in a thing's own frame (placerParts.js's addSolid turns the same way)
const local = (t, [x, z]) => {
  const c = Math.cos(t.yaw ?? 0);
  const s = Math.sin(t.yaw ?? 0);
  const dx = x - t.at[0];
  const dz = z - t.at[1];
  return [dx * c - dz * s, dx * s + dz * c];
};
// the solids a thing lists for itself (a ring of stones, a compound), and whether a point is in one
const inListed = (t, at, pad = 0) => {
  const [x, z] = local(t, at);
  return t.solid.some((s) => (s.circle ? Math.hypot(x - s.circle[0], z - s.circle[1]) < s.circle[2] + pad : Math.abs(x - s.box[0]) < s.box[2] + pad && Math.abs(z - s.box[1]) < s.box[3] + pad));
};
// every spot a quest sends you to on the open ground, and where its people stand
const spotsOf = (s) => [
  ...s.quests.flatMap((q) => q.steps.filter((st) => !st.zone).flatMap((st) => [st.at, ...(st.spots ?? []), ...(st.gates ?? []), ...[].concat(st.spawn ?? []).map((sp) => sp.at)])),
  ...s.life.filter((a) => a.at && !a.zone).map((a) => a.at),
].filter(Boolean);

describe('the shows’ worlds', () => {
  it.each(IDS)('%s plays as written: spawns that can reach you, nobody named twice, a giver for every quest', (id) => {
    const s = site[id];
    expect(spawnProblems(s)).toEqual([]);
    expect(namedTwice(s)).toEqual([]);
    for (const q of s.quests) if (q.giver) expect(s.life.find((a) => a.id === q.giver)?.quest, `${id}/${q.id}`).toSatisfy((v) => [].concat(v).includes(q.id));
    for (const st of s.quests.flatMap((q) => q.steps)) if (st.type === 'talk') expect(s.life.some((a) => a.id === st.actor), `${id}: ${st.actor}`).toBe(true);
  });

  it.each(IDS)('%s has more to do than land and walk: two quests at least', (id) => {
    expect(site[id].quests.length).toBeGreaterThanOrEqual(2);
  });

  it.each(IDS)('%s sends you nowhere under water or inside a landmark’s own solids', (id) => {
    const s = site[id];
    const listed = s.things_all.filter((t) => Array.isArray(t.solid));
    for (const at of spotsOf(s)) {
      expect(standable(s, at), `${id} [${at}] dry`).toBe(true);
      for (const t of listed) expect(inListed(t, at, 0.4), `${id} [${at}] in ${t.kind}`).toBe(false);
    }
  });

  it('gives the sea worlds a sea: open water round Trask’s and Seatos’s islands', () => {
    for (const id of ['trask', 'seatos']) {
      const s = site[id];
      const h = heightFor(s);
      let wet = 0;
      const ring = Array.from({ length: 72 }, (_, i) => [Math.cos((i / 72) * Math.PI * 2) * 620, Math.sin((i / 72) * Math.PI * 2) * 620]);
      for (const [x, z] of ring) if (h(x, z) < s.water.level - 0.3) wet++;
      // (three quarters of the way round, 620 m out, is under water)
      expect(wet / ring.length, id).toBeGreaterThan(0.75);
      for (const p of s.places) expect(h(...p.at), `${id}/${p.id}`).toBeGreaterThan(s.water.level + 0.5);
      expect(h(...s.land.at), id).toBeGreaterThan(s.water.level + 2);
    }
  });

  it('floats Trask’s boats in the harbour’s basin, the quay and the halls dry beside it', () => {
    const s = site.trask;
    const h = heightFor(s);
    const harbour = s.places.find((p) => p.id === 'harbour');
    const boats = harbour.things.filter((t) => t.kind === 'catamaran');
    expect(boats.length).toBeGreaterThanOrEqual(2);
    for (const b of boats) {
      // (a metre of water under each, and the hull at the water's level)
      expect(h(...b.at), `[${b.at}]`).toBeLessThan(s.water.level - 1);
      expect(b.abs && Math.abs(b.y - s.water.level) < 0.5).toBe(true);
    }
    // (the basin opens on the sea: wet all the way out along its cut)
    for (const q of harbour.pits) expect(h(...q.at)).toBeLessThan(s.water.level - 1);
    expect(h(...harbour.at)).toBeGreaterThan(s.water.level + 1);
    for (const row of s.scatter.filter((r) => r.items && FOOT[r.kind])) for (const it of row.items) expect(standable(s, it.at), `${row.kind} [${it.at.map(Math.round)}]`).toBe(true);
    for (const t of harbour.things.filter((t) => !t.abs)) expect(standable(s, t.at), t.kind).toBe(true);
  });

  it('stands Seatos’s cliffs at the island’s edge: the sea within 120 m, 15 m and more below', () => {
    const s = site.seatos;
    const h = heightFor(s);
    const at = s.places.find((p) => p.id === 'cliffs').at;
    const out = Math.hypot(...at);
    const sea = [1.1, 1.2, 1.3].map((k) => h((at[0] / out) * out * k, (at[1] / out) * out * k));
    expect(h(...at)).toBeGreaterThan(s.water.level + 15);
    expect(Math.min(...sea)).toBeLessThan(s.water.level);
  });

  it('keeps the solid landmarks open where you go in: the seeing stone’s middle, the compound’s yard and gate', () => {
    const stone = site.tython.things_all.find((t) => t.kind === 'seeingstone');
    expect(stone.solid.length).toBe(6);
    expect(inListed(stone, stone.at, 1)).toBe(false);
    const compound = site.arvala.things_all.find((t) => t.kind === 'niktocompound');
    expect(inListed(compound, compound.at, 1)).toBe(false);
    // (a way in from outside its walls to the yard, 1.2 m wide at the least: a flood from the middle)
    const open = (x, z) => !compound.solid.some((b) => Math.abs(x - b.box[0]) < b.box[2] + 0.6 && Math.abs(z - b.box[1]) < b.box[3] + 0.6);
    const seen = new Set(['0,0']);
    const todo = [[0, 0]];
    let outside = false;
    while (todo.length && !outside) {
      const [x, z] = todo.pop();
      if (Math.abs(x) > 34 || Math.abs(z) > 36) outside = true;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${z + dz}`;
        if (!seen.has(k) && open(x + dx, z + dz)) seen.add(k), todo.push([x + dx, z + dz]);
      }
    }
    expect(outside).toBe(true);
  });

  it('puts a ride where a quest asks for one, and runs its race over ground a speeder can take', () => {
    for (const id of IDS) {
      const s = site[id];
      const h = heightFor(s);
      for (const r of s.rides) expect(RIDES[r.kind], `${id}: ${r.kind}`).toBeTruthy();
      for (const q of s.quests) {
        const ride = q.steps.find((st) => st.type === 'ride');
        const race = q.steps.find((st) => st.type === 'race');
        if (!ride) continue;
        const parked = s.rides.find((r) => r.kind === ride.kind);
        expect(parked, `${id}/${q.id}`).toBeTruthy();
        // (the ride within a short walk of whoever sends you for it)
        expect(far(parked.at, s.life.find((a) => a.id === q.giver).at), `${id}/${q.id}`).toBeLessThan(60);
        const way = [parked.at, ...race.gates];
        let metres = 0;
        for (let i = 1; i < way.length; i++) {
          const leg = far(way[i - 1], way[i]);
          metres += leg;
          // (no wall of a mesa between two gates: one in six at the steepest, sampled every 4 m)
          for (let t = 0; t < leg; t += 4) {
            const a = [way[i - 1][0] + ((way[i][0] - way[i - 1][0]) * t) / leg, way[i - 1][1] + ((way[i][1] - way[i - 1][1]) * t) / leg];
            const b = [way[i - 1][0] + ((way[i][0] - way[i - 1][0]) * (t + 4)) / leg, way[i - 1][1] + ((way[i][1] - way[i - 1][1]) * (t + 4)) / leg];
            expect(Math.abs(h(...b) - h(...a)), `${id}/${q.id} leg ${i} at ${Math.round(t)} m`).toBeLessThan(2.4);
          }
        }
        // (the time allows it at two thirds of the ride's top speed)
        expect(metres / (RIDES[ride.kind].top * 0.66), `${id}/${q.id}: ${Math.round(metres)} m`).toBeLessThan(race.time);
      }
    }
  });

  it('runs Plazir’s race down the middle of a ring street, clear of every villa', () => {
    const s = site.plazir;
    const palace = s.places.find((p) => p.id === 'palace');
    const gates = s.quests.find((q) => q.id === 'ring').steps.find((st) => st.type === 'race').gates;
    const R = far(gates[0], palace.at);
    const rings = s.paving.filter((v) => v.at && v.w).map((v) => v.r);
    expect(rings.some((r) => Math.abs(r - R) < 1)).toBe(true);
    const villas = s.scatter.filter((r) => r.kind === 'plazirvilla').flatMap((r) => r.items);
    expect(villas.length).toBeGreaterThan(20);
    for (const g of gates) for (const v of villas) expect(far(g, v.at), `[${g.map(Math.round)}]`).toBeGreaterThan(FOOT.plazirvilla[0] / 2);
  });

  it('lets you use what a quest asks you to use from in front of it: Morak’s terminal at the mess’s door', () => {
    const s = site.morak;
    const bunker = s.things_all.find((t) => t.kind === 'bunker');
    const use = s.quests.find((q) => q.id === 'terminal').steps.find((st) => st.type === 'use');
    const [x, z] = local(bunker, use.at);
    // (outside its box, on its door's side (+z), and the door within the spot's reach)
    expect(z).toBeGreaterThan(bunker.opts.d / 2);
    expect(Math.abs(x)).toBeLessThan(3);
    expect(z - bunker.opts.d / 2).toBeLessThan(use.r);
  });

  it('stands nobody and no ride inside Morak’s juggernaut, and runs the road under it', () => {
    const s = site.morak;
    const tank = s.things_all.find((t) => t.kind === 'juggernaut');
    // (49 m long, the catalogue's; 8 m to either side of its middle line covers its wheels)
    const clear = (at) => {
      const [x, z] = local(tank, at);
      return Math.abs(z) > 24.5 + 1 || Math.abs(x) > 8 + 1;
    };
    for (const a of s.life.filter((l) => l.at)) expect(clear(a.at), a.name).toBe(true);
    for (const r of s.rides) expect(clear(r.at), r.kind).toBe(true);
    for (const g of s.quests.find((q) => q.id === 'outrider').steps[1].gates) expect(clear(g), `[${g}]`).toBe(true);
    // (the road's own line through its middle, the tank along it)
    const leg = s.paving.find((v) => v.a && far(v.a, tank.at) < 1);
    expect(leg).toBeTruthy();
    expect(Math.abs(local(tank, leg.b)[0])).toBeLessThan(3);
  });

  it('paves Morak’s convoy road from the jungle to the refinery’s gate', () => {
    const s = site.morak;
    const road = s.paving.filter((v) => v.a);
    expect(road.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < road.length; i++) expect(road[i].a).toEqual(road[i - 1].b);
    expect(far(road.at(-1).b, s.places.find((p) => p.id === 'refinery').at)).toBeLessThan(70);
    expect(s.ground.palette.road).toBeTruthy();
  });
});
