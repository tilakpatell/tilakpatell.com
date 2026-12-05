import { describe, expect, it } from 'vitest';
import { airspaceOf, gateSolids, placedSolids } from './air';
import { PLACED } from '../world/placed';
import { DOORS } from '../world/castle/plan';
import { bakeLand } from '../world/land';
import MEGAKIT from '../../../../public/kit/naturemega/index.json';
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
      expect(MEGAKIT.models[name].height).toBeCloseTo(t.height, 1);
      expect(MEGAKIT.models[name].radius).toBeCloseTo(t.crown, 1);
    }
    const placed = placementsFor(land, 4, 3).filter((it) => TREES[it.model]);
    const trees = treesIn(land, 4, 3);
    expect(trees.length).toBe(placed.length);
    for (const [k, t] of trees.entries()) {
      expect(t.x).toBe(placed[k].x);
      expect(t.top).toBeGreaterThan(placed[k].y + 4);
    }
  });
});
