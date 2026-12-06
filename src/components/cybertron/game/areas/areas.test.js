import { describe, expect, it } from 'vitest';
import { MODELS } from '../catalog';
import { ENEMY_KINDS, ROBOT, VEHICLE, buildWorld, overlap } from '../rules';
import { AREAS, MISSIONS, missionById } from './index';

// whether a circle at (x, z) of radius r is clear of every solid that would
// block it (taller than a step)
function clearAt(world, x, z, r) {
  for (const s of world.solids) {
    if (s.top <= ROBOT.step) continue;
    if (s.kind === 'circle') {
      if (Math.hypot(x - s.x, z - s.z) < s.r + r) return false;
      continue;
    }
    const dx = x - s.x;
    const dz = z - s.z;
    const lx = dx * s.c - dz * s.s;
    const lz = dx * s.s + dz * s.c;
    const cx = Math.max(-s.hw, Math.min(s.hw, lx));
    const cz = Math.max(-s.hd, Math.min(s.hd, lz));
    if (Math.hypot(lx - cx, lz - cz) < r) return false;
  }
  return true;
}

describe.each(Object.values(AREAS))('$name', (area) => {
  const world = buildWorld(area);

  it('stands its loose crates on the floor, clear of the walls', () => {
    for (const c of area.loose ?? []) {
      expect(world.floorAt(c.x, c.z, 50, 60), `${c.x}, ${c.z}`).toBe(0);
      expect(clearAt(world, c.x, c.z, 1.2), `${c.x}, ${c.z}`).toBe(true);
    }
  });

  it('starts everyone clear of the walls, robot or truck', () => {
    for (const at of [area.spawn, ...Object.values(area.spawns)]) {
      expect(clearAt(world, at.x, at.z, ROBOT.radius), `${area.id} at ${at.x},${at.z}`).toBe(true);
      expect(clearAt(world, at.x, at.z, VEHICLE.radius), `${area.id} at ${at.x},${at.z} (truck)`).toBe(true);
    }
  });

  it('has a way back through every bridge', () => {
    for (const x of area.exits) {
      const to = AREAS[x.to];
      expect(to, `${x.id} goes to ${x.to}`).toBeTruthy();
      expect(to.exits.some((y) => y.to === area.id)).toBe(true);
      expect(to.spawns[x.at], `${x.to} has a spawn ${x.at}`).toBeTruthy();
    }
  });

  it("only has models the catalogue has", () => {
    const kinds = [area.player.robot, ...(area.player.vehicle ? [area.player.vehicle] : []), ...area.people.map((p) => p.kind), ...(area.watchers ?? []).map((w) => w.kind), ...(area.stage.parked ?? []).map((p) => p.kind), ...(area.stage.flyovers ?? []), ...(area.stage.watcher ? [area.stage.watcher.kind] : [])];
    for (const k of kinds) expect(MODELS[k], k).toBeTruthy();
    for (const m of area.missions) for (const st of m.steps) for (const e of st.spawn ?? []) expect(Object.keys(ENEMY_KINDS)).toContain(e.kind);
  });

  it('gives each mission to someone who is there, and talks to people who exist', () => {
    const everyone = Object.values(AREAS).flatMap((a) => a.people.map((p) => p.id));
    for (const m of area.missions) {
      expect(area.people.map((p) => p.id)).toContain(m.giver);
      for (const st of m.steps) if (st.type === 'talk') expect(everyone).toContain(st.target);
      for (const r of m.requires ?? []) expect(missionById(r), `${m.id} needs ${r}`).toBeTruthy();
    }
  });

  it('puts every gate and goal inside the bounds, on open ground', () => {
    const B = area.bounds;
    const spots = MISSIONS.filter((m) => m.area === area.id).flatMap((m) => m.steps.flatMap((st) => [...(st.gates ?? []), ...(st.at ? [st.at] : [])]));
    for (const g of spots) {
      expect(g.x > B.minX && g.x < B.maxX && g.z > B.minZ && g.z < B.maxZ).toBe(true);
      expect(clearAt(world, g.x, g.z, 0.5), `${area.id} goal at ${g.x},${g.z}`).toBe(true);
    }
  });

  it('brings every Decepticon in on open ground, not on a roof or in a wall', () => {
    const B = area.bounds;
    for (const m of MISSIONS)
      for (const st of m.steps) {
        if ((st.area ?? m.area) !== area.id) continue;
        for (const e of st.spawn ?? []) {
          const r = ENEMY_KINDS[e.kind].r;
          expect(e.x > B.minX + r && e.x < B.maxX - r && e.z > B.minZ + r && e.z < B.maxZ - r, `${m.id}: ${e.kind} at ${e.x},${e.z}`).toBe(true);
          expect(clearAt(world, e.x, e.z, r + 0.5), `${m.id}: ${e.kind} at ${e.x},${e.z}`).toBe(true);
        }
      }
  });

  it('keeps people and pickups out of the walls', () => {
    for (const p of area.people) expect(clearAt(world, p.x, p.z, ROBOT.radius), `${p.id}`).toBe(true);
    for (const k of area.pickups) expect(clearAt(world, k.x, k.z, 0.5), `${k.id}`).toBe(true);
  });
});

// (a truck takes a bridge by driving into it, and picks a cube up from 5 m)
it('lays nothing to pick up on a bridge', () => {
  for (const a of Object.values(AREAS)) for (const k of a.pickups) for (const x of a.exits) expect(Math.hypot(k.x - x.x, k.z - x.z), `${k.id} by ${x.id}`).toBeGreaterThan(x.r + VEHICLE.radius + 8);
});

it('names every pickup once', () => {
  const ids = Object.values(AREAS).flatMap((a) => a.pickups.map((k) => k.id));
  expect(new Set(ids).size).toBe(ids.length);
});

it('names every mission once, each with an achievement', () => {
  const ids = MISSIONS.map((m) => m.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const m of MISSIONS) expect(m.achievement, m.id).toBeTruthy();
});

// (the keys are the guide's to say, and a phone or a pad has none)
it('names no key in a step', () => {
  for (const m of MISSIONS) for (const st of m.steps) expect(st.text, m.id).not.toMatch(/\((?:[A-Z]|Space|Shift)\)/);
});

it('has enough lying about for every step that collects', () => {
  for (const m of MISSIONS)
    for (const st of m.steps) {
      if (st.type !== 'collect') continue;
      const there = AREAS[st.area ?? m.area].pickups.filter((k) => (!st.kind || k.kind === st.kind) && (!k.mission || k.mission === m.id));
      expect(there.length, `${m.id}: ${st.text}`).toBeGreaterThanOrEqual(st.count);
      // (what may be taken before the step is put back as it starts)
      if (there.some((k) => !k.mission)) expect(st.reset, `${m.id}: ${st.text}`).toBe(st.kind);
    }
});

// How far it is from a to b for a body of radius r, round whatever stands in
// the way: the shortest way over a grid of 8 m cells (Dijkstra), Infinity
// where there is none
function wayLength(world, a, b, r, cell = 8) {
  const B = world.bounds;
  const nx = Math.ceil((B.maxX - B.minX) / cell);
  const nz = Math.ceil((B.maxZ - B.minZ) / cell);
  const ci = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - B.minX) / cell)));
  const cj = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - B.minZ) / cell)));
  const goal = ci(b.x) * nz + cj(b.z);
  const free = new Int8Array(nx * nz); // 0 unknown, 1 free, 2 taken
  const open = (i, j) => {
    const k = i * nz + j;
    if (k === goal) return true;
    if (!free[k]) {
      const x = B.minX + (i + 0.5) * cell;
      const z = B.minZ + (j + 0.5) * cell;
      free[k] = world.near(x, z, r).some((s) => s.top > VEHICLE.step && overlap(s, x, z, r)) ? 2 : 1;
    }
    return free[k] === 1;
  };
  const dist = new Float64Array(nx * nz).fill(Infinity);
  const start = ci(a.x) * nz + cj(a.z);
  dist[start] = 0;
  const heap = [[0, start]];
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const m = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l;
        if (l >= heap.length || heap[i][0] <= heap[m][0]) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  const push = (e) => {
    heap.push(e);
    for (let i = heap.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[i], heap[up]] = [heap[up], heap[i]];
      i = up;
    }
  };
  while (heap.length) {
    const [d, k] = pop();
    if (k === goal) return d;
    if (d > dist[k]) continue;
    const i = Math.floor(k / nz);
    const j = k % nz;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const I = i + di;
        const J = j + dj;
        if ((!di && !dj) || I < 0 || J < 0 || I >= nx || J >= nz || !open(I, J)) continue;
        const nd = d + cell * Math.hypot(di, dj);
        if (nd < dist[I * nz + J]) {
          dist[I * nz + J] = nd;
          push([nd, I * nz + J]);
        }
      }
  }
  return Infinity;
}

// A step against the clock is set from where its giver stands, and has to be
// possible by the streets: the beacons at under half the truck's top speed
// the whole way, the energon at under three quarters of a run (taking the
// nearest cube each time, as the HUD points)
it('gives every step against the clock time enough to do it', () => {
  for (const m of MISSIONS)
    for (const st of m.steps) {
      if (!st.within) continue;
      const area = AREAS[st.area ?? m.area];
      const world = buildWorld(area);
      let at = area.people.find((p) => p.id === m.giver);
      let total = 0;
      if (st.type === 'drive') {
        for (const g of st.gates) {
          total += wayLength(world, at, g, VEHICLE.radius + 0.5);
          at = g;
        }
        expect(total / st.within, `${m.id}: ${Math.round(total)} m in ${st.within} s`).toBeLessThan(VEHICLE.top * 0.5);
      } else if (st.type === 'collect') {
        const left = area.pickups.filter((k) => k.kind === st.kind);
        for (let n = 0; n < st.count; n++) {
          const ways = left.map((k) => wayLength(world, at, k, ROBOT.radius + 0.3));
          const best = ways.indexOf(Math.min(...ways));
          total += ways[best];
          at = left.splice(best, 1)[0];
        }
        expect(total / st.within, `${m.id}: ${Math.round(total)} m in ${st.within} s`).toBeLessThan(ROBOT.run * 0.75);
      }
    }
});
