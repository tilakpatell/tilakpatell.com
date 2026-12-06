// The Rebellion's worlds (rebellion.js), held to what an audit of them found
// (2026-12-06): a landing pad another place's flat had tilted, a crowd whose
// middle was a building's, a "scrapyard" that was a probe droid's scorch in
// snow, worlds with one thing to do. Each rule here is one of those, checked
// on the site as siteOf makes it, with the ground the player walks on.
import { describe, expect, it } from 'vitest';
import { siteOf } from './index';
import { heightFor } from './validity';
import { SITES } from './rebellion';
import { STEP_TYPES } from '../quests';
import { RIDES } from '../rides';
import { WALK } from '../walker';
import TABLE from './footprints.json';

// (and the ground plans of three models these worlds stand outside a city, measured the same way,
// scripts/city-footprints.mjs: in the table they would move other worlds' city lots)
const FOOT = { ...TABLE, bunkerash: [12, 8.9], itt: [5.6, 13], juggernaut: [24.3, 49] };

const IDS = Object.keys(SITES);
const sites = Object.fromEntries(IDS.map((id) => [id, siteOf(id)]));

// everywhere the site sends you: its places, its people, its rides and doors, its quests' spots
function spotsOf(site) {
  const out = [];
  for (const p of site.places) out.push([`place ${p.id}`, p.at]);
  for (const a of site.life) if (!a.zone && a.at) out.push([`${a.name ?? a.kind}`, a.at]);
  for (const r of site.rides) out.push([`ride ${r.kind}`, r.at]);
  for (const z of site.zones) out.push([`door ${z.id}`, z.door.at], [`back ${z.id}`, z.back]);
  for (const q of site.quests)
    for (const st of q.steps) {
      if (st.zone && st.type !== 'enter') continue;
      if (st.at) out.push([`${q.id} ${st.type}`, st.at]);
      for (const s of st.spots ?? []) out.push([`${q.id} spot`, s]);
      for (const g of st.gates ?? []) out.push([`${q.id} gate`, g]);
      for (const sp of [].concat(st.spawn ?? [])) out.push([`${q.id} spawn`, sp.at]);
    }
  return out;
}

// the buildings whose ground plan the table has (a model's box, turned with it): the site's own and its cities'
function boxesOf(site) {
  const out = [];
  for (const t of site.things_all) if (FOOT[t.kind]) out.push({ kind: t.kind, at: t.at, yaw: t.yaw ?? 0, hw: (FOOT[t.kind][0] * (t.scale ?? 1)) / 2, hd: (FOOT[t.kind][1] * (t.scale ?? 1)) / 2 });
  for (const r of site.scatter) if (r.items && r.solid !== false && FOOT[r.kind]) for (const it of r.items) out.push({ kind: r.kind, at: it.at, yaw: it.yaw, hw: (FOOT[r.kind][0] * it.scale) / 2, hd: (FOOT[r.kind][1] * it.scale) / 2 });
  return out;
}
const within = (b, [x, z], pad = 0) => {
  const dx = x - b.at[0];
  const dz = z - b.at[1];
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return Math.abs(dx * c - dz * s) < b.hw + pad && Math.abs(dx * s + dz * c) < b.hd + pad;
};

// What can be walked to from a spot, and what can walk to it, on a 4 m grid of
// the site's ground: a step up is refused where the walker's is (the ground's
// normal under WALK.steep), and water deeper than it wades
const G = 4;
const R = 480;
const N = (2 * R) / G + 1;
const STEEPEST = Math.sqrt(1 - WALK.steep ** 2) / WALK.steep; // the rise over the run where the normal's y is WALK.steep
function walks(site) {
  const h = heightFor(site);
  const H = new Float32Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) H[i * N + j] = h(-R + i * G, -R + j * G);
  const cell = ([x, z]) => Math.round((x + R) / G) * N + Math.round((z + R) / G);
  const dry = (n) => site.water?.level == null || H[n] >= site.water.level - WALK.wade;
  const step = (a, b, d) => dry(b) && (H[b] - H[a]) / d <= STEEPEST;
  const flood = (from, out) => {
    const seen = new Uint8Array(N * N);
    const todo = [from];
    seen[from] = 1;
    while (todo.length) {
      const c = todo.pop();
      const ci = Math.floor(c / N);
      const cj = c % N;
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          const ni = ci + di;
          const nj = cj + dj;
          if ((!di && !dj) || ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
          const n = ni * N + nj;
          if (seen[n]) continue;
          const d = G * Math.hypot(di, dj);
          if (out ? step(c, n, d) : step(n, c, d)) {
            seen[n] = 1;
            todo.push(n);
          }
        }
    }
    return seen;
  };
  const land = cell(site.land.at);
  return { there: flood(land, true), back: flood(land, false), cell };
}

describe.each(IDS)('%s', (id) => {
  const site = sites[id];
  const h = heightFor(site);

  it('sets you down on level ground: no other place’s flat reaches the pad', () => {
    const [x, z] = site.land.at;
    const y = h(x, z);
    for (let a = 0; a < 8; a++) expect(Math.abs(h(x + Math.cos(a * 0.785) * 22, z + Math.sin(a * 0.785) * 22) - y)).toBeLessThan(0.05);
  });

  it('can be walked: every place, person, ride, door and quest spot from the ship, and back to it', () => {
    const { there, back, cell } = walks(site);
    const lost = spotsOf(site).filter(([, at]) => !there[cell(at)] || !back[cell(at)]).map(([what, at]) => `${what} at ${at}`);
    expect(lost).toEqual([]);
  });

  it('stands nobody, and sends nobody, inside a building', () => {
    const boxes = boxesOf(site);
    const inside = spotsOf(site)
      .filter(([what]) => !what.startsWith('place '))
      .flatMap(([what, at]) => boxes.filter((b) => within(b, at, 0.5)).map((b) => `${what} at ${at} in a ${b.kind}`));
    expect(inside).toEqual([]);
  });

  it('stands its buildings on level ground, and none through another', () => {
    const boxes = boxesOf(site);
    const tilted = boxes.filter((b) => {
      const ys = [-1, 1].flatMap((i) => [-1, 1].map((j) => h(b.at[0] + i * b.hw * Math.cos(b.yaw) + j * b.hd * Math.sin(b.yaw), b.at[1] - i * b.hw * Math.sin(b.yaw) + j * b.hd * Math.cos(b.yaw))));
      return Math.max(...ys) - Math.min(...ys) > 0.5;
    });
    expect(tilted.map((b) => `${b.kind} at ${b.at.map(Math.round)}`)).toEqual([]);
    // (the houses and landmarks: stalls and crates on a pavement may touch)
    const big = boxes.filter((b) => Math.min(b.hw, b.hd) > 4);
    const through = [];
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) if (Math.hypot(big[i].at[0] - big[j].at[0], big[i].at[1] - big[j].at[1]) < Math.min(big[i].hw, big[i].hd) + Math.min(big[j].hw, big[j].hd) - 0.5) through.push(`${big[i].kind} and ${big[j].kind} at ${big[i].at.map(Math.round)}`);
    expect(through).toEqual([]);
  });

  it('keeps everything dry: nothing placed, and nobody stood, under the water', () => {
    if (site.water?.level == null) return;
    const wet = [...spotsOf(site), ...site.things_all.map((t) => [t.kind, t.at])].filter(([, at]) => h(...at) < site.water.level + 0.2).map(([what, at]) => `${what} at ${at}`);
    expect(wet).toEqual([]);
  });

  // the owner's rule: every planet has things of its own to do, not only a landing and a walk
  it('has three things to do, each given by someone who is there, in steps the quests know', () => {
    expect(site.quests.length).toBeGreaterThanOrEqual(3);
    const people = new Set(site.life.map((a) => a.id).filter(Boolean));
    for (const q of site.quests) {
      expect(people.has(q.giver), `${q.id}’s giver`).toBe(true);
      expect(site.life.some((a) => [a.quest ?? []].flat().includes(q.id)), `${q.id} is somebody’s to give`).toBe(true);
      for (const st of q.steps) {
        expect(STEP_TYPES).toContain(st.type);
        if (st.type === 'talk') expect(people.has(st.actor), `${q.id} talks to ${st.actor}`).toBe(true);
        if (st.type === 'ride' || st.ride) expect(site.rides.some((r) => r.kind === (st.kind ?? st.ride)), `${q.id} rides a ${st.kind ?? st.ride}`).toBe(true);
        if (st.type === 'enter') expect(site.zones.some((z) => z.id === st.zone), `${q.id} enters ${st.zone}`).toBe(true);
      }
      for (const need of q.after ?? []) expect(site.quests.some((o) => o.id === need), `${q.id} after ${need}`).toBe(true);
    }
    for (const r of site.rides) expect(RIDES[r.kind], r.kind).toBeTruthy();
  });

  it('gives a race room: each gate within a run of the last, at the pace of what is ridden', () => {
    for (const q of site.quests)
      for (const st of q.steps.filter((s) => s.type === 'race')) {
        const pace = st.ride ? RIDES[st.ride].top : WALK.run;
        let length = 0;
        for (let i = 1; i < st.gates.length; i++) length += Math.hypot(st.gates[i][0] - st.gates[i - 1][0], st.gates[i][1] - st.gates[i - 1][1]);
        // (the gates alone at three quarters of the top speed, and a quarter of the time over for the first of them)
        expect(length / (pace * 0.75), `${q.id}: ${Math.round(length)} m in ${st.time} s`).toBeLessThan(st.time * 0.75);
      }
  });
});

describe('the Rebellion’s worlds', () => {
  it('build no scrapyard out of snow: the probe droid’s wreck is Hoth’s', () => {
    for (const id of IDS) expect(sites[id].things_all.filter((t) => t.kind === 'probewreck'), id).toEqual([]);
  });

  it('fill the Holy City with its towers as well as its houses', () => {
    const rows = sites.jedha.scatter.filter((r) => r.items);
    expect(rows.find((r) => r.kind === 'jedhatower')?.items.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(rows.find((r) => r.kind === 'jedhahouse').items.length).toBeGreaterThan(40);
  });

  it('shut Tivik’s alley: blocks on both sides of you where Cassian stands, and one across its end', () => {
    const site = sites.kafrene;
    const boxes = boxesOf(site).filter((b) => b.kind === 'kafreneshack');
    const [x, z] = site.life.find((a) => a.id === 'cassian').at;
    for (const [dx, dz] of [[-5, 0], [5, 0], [0, -22]]) expect(boxes.some((b) => within(b, [x + dx, z + dz])), `${dx}, ${dz}`).toBe(true);
    expect(boxes.some((b) => within(b, [x, z + 14]))).toBe(false);
  });
});
