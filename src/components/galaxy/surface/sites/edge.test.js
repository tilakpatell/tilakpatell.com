// The edge worlds and Bespin, held to what their audit found (2026-12-06,
// docs/superpowers/evidence/sw-audit-edge-bespin/README.md): Mustafar's lava
// falls pour down the butte and into the lava, not inside the rock; and in
// every room you go into on these worlds the camera has somewhere to stand
// behind you as you come in, inside the room's own walls.
import { describe, expect, it } from 'vitest';
import { siteOf } from './index';
import { heightFor } from './validity';
import { fallAt } from '../props/edge';

const WORLDS = ['mustafar', 'scarif', 'bespin'];

describe('Mustafar’s lava falls', () => {
  const site = siteOf('mustafar');
  const height = heightFor(site);
  const falls = site.things_all.filter((t) => t.kind === 'lavafall');
  // where the curtain's middle is at `v` of the way down, in the world
  const down = (t, v) => {
    const [y, z] = fallAt(v, t.opts);
    return { x: t.at[0] + Math.sin(t.yaw) * z, z: t.at[1] + Math.cos(t.yaw) * z, y: t.y + y };
  };

  it('there are three, each on the rim of the butte', () => {
    expect(falls).toHaveLength(3);
    for (const t of falls) expect(Math.abs(height(...t.at) - t.y), String(t.at)).toBeLessThan(1.5);
  });

  it('each curtain runs down outside the rock, from its lip to its foot', () => {
    for (const t of falls)
      for (let v = 0.2; v <= 0.81; v += 0.1) {
        const p = down(t, v);
        expect(p.y - height(p.x, p.z), `${t.at} at ${v.toFixed(1)}`).toBeGreaterThan(0.5);
      }
  });

  it('each one’s lip is level across its width (no end of it hangs in the air)', () => {
    for (const t of falls)
      for (const o of [-0.4, 0.4]) {
        const x = t.at[0] + Math.cos(t.yaw) * t.opts.w * o;
        const z = t.at[1] - Math.sin(t.yaw) * t.opts.w * o;
        expect(Math.abs(height(x, z) - t.y), `${t.at} ${o}`).toBeLessThan(2.5);
      }
  });

  it('each one falls into lava: its foot under the lava’s level, the ground there under it too', () => {
    const lava = site.water.level;
    for (const t of falls) {
      const foot = down(t, 1);
      expect(foot.y, String(t.at)).toBeLessThan(lava);
      expect(height(foot.x, foot.z), String(t.at)).toBeLessThan(lava);
    }
  });
});

// Scarif is drawn on the game's own ground (the pack's height map, 0 at the
// landing): one base island west of the landing, and a lagoon a hand deep to
// 2 m deep everywhere else. A place's flat with no height of its own takes
// the ground's at its middle, so one laid out on the lagoon levels itself
// under the sea. (The height map is the bucket's: what holds here is the
// rule in the data, measured in the evidence.)
describe('Scarif’s places on the lagoon', () => {
  const site = siteOf('scarif');
  const sea = site.water.level;
  const place = (id) => site.places.find((p) => p.id === id);

  it('the Citadel, the master switch, the beach and the rebel landing each stand on sand of their own, over the sea', () => {
    for (const id of ['citadel', 'switch', 'beach', 'uwing']) {
      const flat = place(id).flat;
      expect(flat?.h, id).toBeGreaterThan(sea + 0.4);
      // (a bar, not a hill: under 2 m over the water)
      expect(flat.h, id).toBeLessThan(sea + 2);
    }
  });

  it('everything a place puts down, and everyone at it, is on its sand', () => {
    for (const id of ['citadel', 'switch', 'beach', 'uwing']) {
      const p = place(id);
      for (const t of p.things ?? []) expect(Math.hypot(t.at[0] - p.at[0], t.at[1] - p.at[1]), `${id} ${t.kind}`).toBeLessThanOrEqual(p.flat.r);
    }
    const on = (at, id) => Math.hypot(at[0] - place(id).at[0], at[1] - place(id).at[1]) <= place(id).flat.r;
    const named = (id) => site.life.find((a) => a.id === id);
    expect(on(named('sefla').at, 'beach')).toBe(true);
    expect(on(site.zones.find((z) => z.id === 'vault').door.at, 'citadel')).toBe(true);
    expect(on(site.zones.find((z) => z.id === 'vault').back, 'citadel')).toBe(true);
  });


  it('the U-wing on the rebel landing sits on its bar (its height is its middle’s, 3.3 m tall)', () => {
    const uwing = site.skyships.find((k) => k.kind === 'uwing');
    expect(uwing.at[1] - place('uwing').flat.h).toBeGreaterThan(1.6);
    expect(uwing.at[1] - place('uwing').flat.h).toBeLessThan(2.6);
  });
});

// Cloud City is drawn on the game's own level: platforms and gangways with
// nothing between them, and (level/colliders.js) every flat piece of it a
// floor, a roof and a ceiling too, so whoever is put down under one stands on
// top of it. What the site puts on the main map stands on a floor open to
// the sky. The floors are the pack's own pieces, measured off its cells
// (docs/superpowers/evidence/sw-audit-edge-bespin/README.md): [x0, x1, z0, z1],
// or a round platform's [x, z, r].
const OPEN = {
  platform: [-81.45, 151.3, 30.7], // landingplatform_besbin_01_base_huge
  walkway: [-96.8, -66.1, 89.8, 120.6], // …_walkway_huge, twice
  xwingWalk: [-120.1, -109.8, 56.3, 66.6],
  east: [-19.35, -140.8, 15.3], // …_base_2048
  eastWalk: [-27.0, -11.7, -125.4, -110.1],
  squareWest: [22.2, 42.7, -58.9, -38.4], // pedestrianplatform_base_xcross
  squareEast: [58.1, 78.6, -58.9, -38.4], // …_tcross
  link: [42.7, 58.1, -53.8, -43.5],
  north: [27.4, 37.6, -38.4, -17.9],
  south: [27.4, 37.6, -96.0, -58.9],
  toWorks: [63.2, 73.4, -72.3, -58.9],
  toTower: [63.2, 73.4, -38.4, -30.7],
};
// what the game stands on them that nobody is put inside: the sculpture and
// the shelter in the squares, Slave I and the X-wing on their pads
const STANDS = [
  [27.4, 37.5, -53.7, -43.6],
  [64.2, 72.4, -52.7, -44.5],
  [-32.0, -12.0, -151.0, -132.0],
];
const within = (r, [x, z], grow = 0) => (r.length === 3 ? Math.hypot(x - r[0], z - r[1]) <= r[2] + grow : x >= r[0] - grow && x <= r[1] + grow && z >= r[2] - grow && z <= r[3] + grow);
const open = (at, inset = 0.4) => Object.values(OPEN).some((r) => within(r, at, -inset)) && !STANDS.some((r) => within(r, at));

describe('Cloud City on the game’s level', () => {
  const site = siteOf('bespin');
  // (what flies, hangs under the city or is the built chamber inside the game's works)
  const elsewhere = (t) => t.kind === 'weathervane' || t.kind === 'carbonchamber' || t.kind === 'carbonite';
  const walkers = site.life.filter((a) => !a.zone && a.y == null);

  it('you land, and everyone stands or walks, on a floor open to the sky', () => {
    expect(open(site.land.at, 5), 'the landing').toBe(true);
    for (const a of walkers) for (const p of a.path ?? [a.at]) expect(open(p), `${a.kind} ${a.id ?? ''} at ${p}`).toBe(true);
  });

  it('a crowd’s whole spread and roam stays on its floors', () => {
    for (const a of walkers.filter((q) => !q.path && !q.needs)) {
      const reach = (a.spread ?? 0) + (a.still ? 0 : (a.roam ?? 0));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = [a.at[0] + dx * reach, a.at[1] + dz * reach];
        expect(Object.values(OPEN).some((r) => within(r, p)), `${a.kind} ${a.id ?? ''} ${reach} m from ${a.at}`).toBe(true);
      }
    }
  });

  it('every door, every way back out and every loose thing is on one too', () => {
    for (const z of site.zones) {
      expect(open(z.door.at), `${z.id}'s door`).toBe(true);
      if (z.back) expect(open(z.back, 1), `${z.id}'s way out`).toBe(true);
    }
    for (const t of site.things_all.filter((q) => !q.game && !elsewhere(q))) expect(open(t.at), `${t.kind} at ${t.at}`).toBe(true);
    for (const w of site.wants.filter((q) => !q.zone)) expect(open(w.at), w.id).toBe(true);
  });

  it('the things stand on the floor’s top, not at the built deck’s 0 inside it', () => {
    for (const t of site.things_all.filter((q) => !q.game && !elsewhere(q))) expect(t.y, `${t.kind} at ${t.at}`).toBeGreaterThanOrEqual(0.7);
  });

  it('a quest’s spots and its race’s gates out on the city are on its floors, each gate a run from the last', () => {
    for (const q of site.quests)
      for (const st of q.steps.filter((s) => !s.zone || s.type === 'enter')) {
        if (st.at) expect(open(st.at), `${q.id} ${st.type}`).toBe(true);
        const from = st.start?.find((e) => e.to)?.to;
        if (from) expect(open(from, 1), `${q.id} start`).toBe(true);
        let last = from ?? null;
        for (const g of st.gates ?? []) {
          expect(open(g), `${q.id} gate ${g}`).toBe(true);
          if (last) expect(Math.hypot(g[0] - last[0], g[1] - last[1])).toBeLessThan(40);
          last = g;
        }
      }
  });

  it('the people who walk between the places they want walk a line that stays on the plaza', () => {
    const spots = site.wants.filter((w) => !w.zone).map((w) => w.at);
    const home = site.life.find((a) => a.needs && !a.zone).at;
    const pts = [home, ...spots];
    for (const a of pts) for (const b of pts) for (let t = 0; t <= 1; t += 0.05) expect(Object.values(OPEN).some((r) => within(r, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])), `${a} to ${b}`).toBe(true);
  });
});

// The camera's rule inside (scene.js: "inside, the camera keeps inside the
// walls"): the room is the first of `rooms` you stand in, else the zone's
// bounds as a box; the camera is kept 0.4 m inside a box and 0.5 m inside a
// round one. CAM.dist is 4.8 m behind you.
const DIST = 4.8;
const roomOf = (inside, [x, z]) => inside.rooms?.find(([cx, cz, hw, hd, y0, y1]) => Math.abs(x - cx) <= hw && Math.abs(z - cz) <= hd && 0 >= y0 - 0.5 && 0 < y1) ?? [0, 0, inside.bounds[0], inside.bounds[1], 0, inside.bounds[2]];
const kept = ([cx, cz, hw, hd, , , round], [x, z]) => {
  if (round) {
    const d = Math.hypot(x - cx, z - cz);
    return d > hw - 0.5 ? [cx + ((x - cx) / d) * (hw - 0.5), cz + ((z - cz) / d) * (hw - 0.5)] : [x, z];
  }
  return [Math.min(Math.max(x, cx - hw + 0.4), cx + hw - 0.4), Math.min(Math.max(z, cz - hd + 0.4), cz + hd - 0.4)];
};

describe('the rooms of the edge worlds and Bespin', () => {
  const zones = WORLDS.flatMap((id) => siteOf(id).zones.filter((z) => z.inside).map((z) => [`${id}/${z.id}`, z.inside]));

  it('there are six of them', () => {
    expect(zones.map(([name]) => name)).toEqual(['mustafar/council', 'scarif/vault', 'bespin/dining', 'bespin/carbon', 'bespin/reactor', 'bespin/corridor']);
  });

  it.each(zones)('%s: as you come in, the camera has 2.5 m to stand in behind you', (name, inside) => {
    const [x, z] = inside.spawn;
    const yaw = inside.yaw ?? 0;
    const want = [x - Math.sin(yaw) * DIST, z - Math.cos(yaw) * DIST];
    const cam = kept(roomOf(inside, inside.spawn), want);
    expect(Math.hypot(cam[0] - x, cam[1] - z)).toBeGreaterThan(2.5);
  });

  it.each(zones)('%s: every room lies within the zone’s bounds', (name, inside) => {
    const [bw, bd, bh] = inside.bounds;
    for (const [cx, cz, hw, hd, , y1] of inside.rooms ?? []) {
      expect(Math.abs(cx) + hw).toBeLessThanOrEqual(bw);
      expect(Math.abs(cz) + hd).toBeLessThanOrEqual(bd);
      expect(y1).toBeLessThanOrEqual(bh);
    }
  });

  // (what each is built as: props/edge.js's councilroom, R 11; props/
  // insideBespin.js's carboninside, R 16 under a ceiling at 11, and
  // corridorinside, its end walls at ±29)
  it('the round rooms keep the camera inside their round walls, the corridor inside its ends', () => {
    const of = (name) => zones.find(([n]) => n === name)[1];
    const council = of('mustafar/council').rooms[0];
    expect(council[6]).toBe(true);
    expect(council[2]).toBeLessThanOrEqual(11);
    const carbon = of('bespin/carbon').rooms[0];
    expect(carbon[6]).toBe(true);
    expect(carbon[2]).toBeLessThanOrEqual(16);
    expect(carbon[5]).toBeLessThanOrEqual(11);
    const corridor = of('bespin/corridor').rooms[0];
    expect(corridor[3]).toBeLessThan(29);
  });
});
