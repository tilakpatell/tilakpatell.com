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
