import { describe, expect, it } from 'vitest';
import { airspaceOf, gateSolids, placedSolids } from './air';
import { PLACED } from '../world/placed';
import { DOORS } from '../world/castle/plan';
import { bakeLand } from '../world/land';
import MEGAKIT from '../../../../public/kit/naturemega/index.json';
import OWN from '../../../../public/kit/hogwarts-trees/index.json';
import { TREES, placementsFor, treesIn } from '../world/scatter';
import { heightAt } from '../world/terrain';

// (a coarse bake: the trees’ rule is the same)
const land = bakeLand({ step: 20 });

describe('what a broom meets outside the castle', () => {
  it('stands the boats, the standing stones and the pitch’s towers up', () => {
    const solids = placedSolids();
    const boats = PLACED.filter((p) => p.model === 'boat');
    expect(boats.length).toBeGreaterThan(0);
    for (const b of boats) {
      const s = solids.find((x) => x.x === b.at[0] && x.z === b.at[1]);
      expect(s).toBeDefined();
      expect(s.y1).toBeGreaterThan(b.y + 1);
    }
    expect(solids.filter((s) => s.id.includes('standing-stone')).length).toBe(PLACED.filter((p) => p.model === 'standing-stone').length);
  });

  it('holds a shut gate’s leaves in the way, and lets the broom through it open', () => {
    const gates = gateSolids();
    const gate = DOORS.find((d) => d.kind === 'gate');
    const s = gates.solids.find((g) => g.id === `gate-${gate.id}`);
    expect(s.y1).toBeCloseTo(gate.y + gate.h);
    gates.open(gate.id, 1);
    expect(s.y1).toBe(-Infinity);
    gates.open(gate.id, 0.2);
    expect(s.y1).toBeCloseTo(gate.y + gate.h);
    // (a door with no height of its own, the greenhouse’s, on the ground under it)
    const low = DOORS.find((d) => d.kind === 'gate' && d.y == null);
    if (low) expect(gates.solids.find((g) => g.id === `gate-${low.id}`).y1).toBeCloseTo(heightAt(low.at[0], low.at[1]) + low.h);
  });

  it('puts a lone tree’s crown under the broom where it stands, and nothing beside it', () => {
    const space = airspaceOf({ land, tier: 'high', landmarks: { colliders: [] }, groundAt: heightAt });
    const tree = treesIn(land, 4, 3).find((t) => t.r > 2);
    expect(space.floor(tree.x, tree.z, 50)).toBeGreaterThanOrEqual(tree.top - 1e-6);
    expect(space.steep(tree.x, tree.z)).toBe(true);
    // (and with no land to place them by, no trees: as before)
    const bare = airspaceOf({ landmarks: { colliders: [] }, groundAt: heightAt });
    expect(bare.floor(tree.x, tree.z, 50)).toBeLessThan(tree.top);
    expect(heightAt(tree.x, tree.z)).toBeLessThan(tree.top);
  });

  it('stands the scatter’s trees up as the pools place them, as tall and as wide as the kit’s', () => {
    for (const [name, t] of Object.entries(TREES)) {
      const row = MEGAKIT.models[name] ?? OWN.models[name];
      expect(row.height).toBeCloseTo(t.height, 1);
      expect(row.radius).toBeCloseTo(t.crown, 1);
    }
    const placed = placementsFor(land, 4, 3).filter((it) => TREES[it.model]);
    const trees = treesIn(land, 4, 3);
    expect(trees.length).toBe(placed.length);
    for (const [k, t] of trees.entries()) {
      expect(t.x).toBe(placed[k].x);
      expect(t.top).toBeGreaterThan(placed[k].y + 4);
    }
  });

  it('does not lift a rider under a crown to the top of the tree: the trunk is in the way there, the crown over it', () => {
    const space = airspaceOf({ land, tier: 'high', landmarks: { colliders: [] }, groundAt: heightAt });
    const tree = treesIn(land, 4, 3).find((t) => t.r > 2 && t.base - heightAt(t.x, t.z) > 2);
    const x = tree.x + tree.r * 0.5;
    const g = heightAt(x, tree.z);
    // (mounting at the tree's foot: the floor is the ground, not the crown)
    expect(space.floor(x, tree.z, g + 1)).toBeLessThan(g + 1);
    // (up in the crown, or over it: the crown's top)
    expect(space.floor(x, tree.z, tree.base + 0.5)).toBeCloseTo(tree.top);
    expect(space.floor(x, tree.z, tree.top + 5)).toBeCloseTo(tree.top);
    // (the trunk stands up to the crown's foot round a rider flying there, and goes when the rider has gone)
    space.step([tree.x + 3, g + 1, tree.z]);
    const trunk = space.solids.find((s) => s.id === 'trunk' && s.x === tree.x && s.z === tree.z);
    expect(trunk).toBeDefined();
    expect(trunk.y1).toBeCloseTo(tree.base);
    expect(trunk.r).toBeLessThan(1.2);
    space.step([tree.x + 500, g + 1, tree.z + 500]);
    expect(space.solids.find((s) => s.id === 'trunk' && s.x === tree.x && s.z === tree.z)).toBeUndefined();
  });

  it('flies a rider at the tree’s foot out sideways, not up to its top (the flight’s own step)', async () => {
    const { mount, stepBroom } = await import('../rules/flight');
    const space = airspaceOf({ land, tier: 'high', landmarks: { colliders: [] }, groundAt: heightAt });
    const tree = treesIn(land, 4, 3).find((t) => t.r > 2 && t.base - heightAt(t.x, t.z) > 2);
    const x = tree.x + tree.r * 0.5;
    const g = heightAt(x, tree.z);
    let rider = mount({ x, y: g, z: tree.z, yaw: 0 });
    space.step(rider.p);
    for (let k = 0; k < 30; k++) rider = stepBroom(rider, undefined, 1 / 30, { floorAt: space.floor, solids: space.solids, steep: space.steep, edge: space.edge, glide: true });
    expect(rider.p[1]).toBeLessThan(tree.base);
  });
  it('keeps a rider who mounts deep in the forest under its crowns, and lets one over them skim them', async () => {
    const { mount, stepBroom } = await import('../rules/flight');
    const space = airspaceOf({ land, tier: 'high', landmarks: { colliders: [] }, groundAt: heightAt });
    // (a point well inside the forest, with no lone crown over it: only the forest's own crowns)
    const cv = {};
    let at = null;
    for (let x = -600; x < 0 && !at; x += 7)
      for (let z = -600; z < 0 && !at; z += 7) {
        land.coverAt(x, z, cv);
        if (cv.forest > 0.7 && space.treeTop(x, z, heightAt(x, z) + 1) === -Infinity && space.treeTop(x, z) > heightAt(x, z) + 8) at = [x, z];
      }
    expect(at).not.toBeNull();
    const [x, z] = at;
    const g = heightAt(x, z);
    const top = space.treeTop(x, z);
    // (the mount, which asks for no height: the forest's floor, not its crowns)
    expect(space.floor(x, z)).toBeLessThan(g + 1);
    expect(space.floor(x, z, g + 1)).toBeLessThan(g + 1);
    // (up over them: the crowns, and no place to land)
    expect(space.floor(x, z, top + 5)).toBeCloseTo(top);
    expect(space.steep(x, z, top + 5)).toBe(true);
    // (the flight's own step: a rider up off the forest's floor stays under the crowns)
    let rider = mount({ x, y: space.floor(x, z), z, yaw: 0 });
    space.step(rider.p);
    for (let k = 0; k < 30; k++) rider = stepBroom(rider, undefined, 1 / 30, { floorAt: space.floor, solids: space.solids, steep: space.steep, edge: space.edge, glide: true });
    expect(rider.p[1]).toBeLessThan(g + 4);
  });
});
