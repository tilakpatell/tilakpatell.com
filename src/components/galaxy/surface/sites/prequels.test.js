// The prequels' six worlds, held to what their audit found (2026-12-06,
// docs/superpowers/evidence/sw-audit-prequels/README.md): a bridge at its
// pit's rim, a sinkhole you can walk out of, a landmark wholly on its flat,
// a switch you can get to, nobody in a chasm, and three things to do each.
import { describe, expect, it } from 'vitest';
import { siteOf } from './index';
import { heightFor } from './validity';
import { WALK } from '../walker';
import { RIDES } from '../rides';
import FOOT from './footprints.json';
import { SITES, PAU_PIT, CHASM, VAULT_DOOR } from './prequels';

const IDS = Object.keys(SITES);
// the steepest a steep-sided pit's wall gets (terrain.js's dug: a smoothstep over the last three tenths of its radius)
const steepest = ({ r, depth }) => (1.5 * depth) / (0.3 * r);
const upOf = (slope) => 1 / Math.hypot(1, slope); // (a slope's normal, its share straight up: what walker.js's `steep` is held against)
// a footprinted thing's box, [w, d] in metres about its middle, and a point's place in it
const boxOf = (t) => {
  const f = FOOT[t.kind] ?? (t.kind === 'bunker' ? [t.opts?.w ?? 14, t.opts?.d ?? 10] : null);
  return f && { at: t.at, hw: (f[0] * (t.scale ?? 1)) / 2, hd: (f[1] * (t.scale ?? 1)) / 2, yaw: t.yaw ?? 0 };
};
const within = (b, [x, z], pad = 0) => {
  const dx = x - b.at[0];
  const dz = z - b.at[1];
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return Math.abs(dx * c - dz * s) < b.hw + pad && Math.abs(dx * s + dz * c) < b.hd + pad;
};
const corners = (b) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [b.at[0] + i * b.hw * Math.cos(b.yaw) + j * b.hd * Math.sin(b.yaw), b.at[1] - i * b.hw * Math.sin(b.yaw) + j * b.hd * Math.cos(b.yaw)]);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('the prequels’ worlds', () => {
  it('Utapau’s sinkhole can be walked down into and out of, and Mygeeto’s chasm cannot', () => {
    expect(upOf(steepest(PAU_PIT))).toBeGreaterThan(WALK.steep + 0.03);
    expect(upOf(steepest(CHASM))).toBeLessThan(WALK.steep);
    // (and the ground as made: the steepest metre of the sinkhole's wall, on a line out from its middle)
    const site = siteOf('utapau');
    const h = heightFor(site);
    const [cx, cz] = site.places.find((p) => p.id === 'pau').at;
    let worst = 0;
    for (let d = 0; d < PAU_PIT.r + 4; d += 0.5) worst = Math.max(worst, Math.abs(h(cx + d + 0.5, cz) - h(cx + d, cz)) / 0.5);
    expect(upOf(worst)).toBeGreaterThan(WALK.steep);
  });

  it.each(IDS)('%s: a bridge over a pit stands at its rim and reaches both sides', (id) => {
    const site = siteOf(id);
    for (const p of site.places)
      for (const t of p.things.filter((q) => q.kind === 'skybridge')) {
        const pit = p.pits.find((q) => far(q.at, t.at) < 1);
        expect(pit, `${p.id}: a bridge with nothing under it`).toBeTruthy();
        expect(t.y).toBe(pit.depth);
        expect(t.opts.len / 2).toBeGreaterThan(pit.r);
      }
  });

  it.each(IDS)('%s: every building stands wholly on its place’s flat', (id) => {
    const site = siteOf(id);
    for (const p of site.places.filter((q) => q.flat))
      for (const t of p.things) {
        const b = boxOf(t);
        if (!b) continue;
        for (const c of corners(b)) expect(far(c, p.at), `${p.id}: ${t.kind}`).toBeLessThanOrEqual(p.flat.r);
      }
  });

  it.each(IDS)('%s: every switch on the ground can be got to', (id) => {
    const site = siteOf(id);
    const boxes = site.things_all.map(boxOf).filter(Boolean);
    for (const q of site.quests)
      for (const st of q.steps.filter((s) => s.type === 'use' && !s.zone)) {
        // somewhere within the step's ring that is a body's width clear of every wall
        const open = Array.from({ length: 24 }, (_, i) => [st.at[0] + Math.cos(i * 0.2618) * (st.r - 0.5), st.at[1] + Math.sin(i * 0.2618) * (st.r - 0.5)]).concat([st.at]);
        expect(open.some((pt) => boxes.every((b) => !within(b, pt, WALK.radius + 0.3))), `${q.id}: ${st.id}`).toBe(true);
      }
  });

  it('Mygeeto’s vault door is on the block’s front, outside its walls', () => {
    const site = siteOf('mygeeto');
    const block = boxOf(site.things_all.find((t) => t.kind === 'mygeetoblock' && t.place === 'vaults'));
    expect(within(block, VAULT_DOOR)).toBe(false);
    expect(within(block, VAULT_DOOR, 3)).toBe(true);
    const zone = site.zones.find((z) => z.id === 'vault');
    expect(within(block, zone.back, WALK.radius)).toBe(false);
  });

  it('nobody stands, spawns or is sent into Mygeeto’s chasm, but onto its bridge', () => {
    const site = siteOf('mygeeto');
    const pits = site.ground.pits;
    const inPit = (at, pad = 0) => pits.some((p) => far(p.at, at) < p.r + pad);
    for (const a of site.life.filter((l) => l.at && !l.zone)) expect(inPit(a.at, (a.spread ?? 0) + (a.roam ?? 0)), a.name).toBe(false);
    const steps = site.quests.flatMap((q) => q.steps.filter((s) => !s.zone));
    for (const sp of steps.flatMap((s) => [].concat(s.spawn ?? []))) expect(inPit(sp.at, sp.spread ?? 0), sp.tag).toBe(false);
    for (const at of steps.flatMap((s) => [...(s.spots ?? []), ...(s.type === 'use' ? [s.at] : [])])) expect(inPit(at)).toBe(false);
    // (the one spot over it is the middle of the bridge's deck)
    const bridge = site.things_all.find((t) => t.kind === 'skybridge');
    for (const st of steps.filter((s) => s.type === 'reach' && inPit(s.at))) expect(far(st.at, bridge.at)).toBeLessThan(bridge.opts.w / 2);
  });

  it.each(IDS)('%s: a quest’s foes are put out clear of every solid building', (id) => {
    const site = siteOf(id);
    const boxes = site.things_all.filter((t) => t.solid !== false && !(t.y < 0)).map(boxOf).filter(Boolean);
    const spawns = site.quests.flatMap((q) => q.steps.filter((s) => !s.zone).flatMap((s) => [].concat(s.spawn ?? [])));
    for (const sp of spawns) for (const b of boxes) expect(within(b, sp.at, sp.spread ?? 0), `${sp.tag} in a building`).toBe(false);
  });

  it.each(IDS)('%s has three things to do or more, and its rides are ones you can ride', (id) => {
    const site = siteOf(id);
    for (const r of site.rides) expect(RIDES[r.kind], r.kind).toBeTruthy();
    expect(site.quests.length + new Set(site.rides.map((r) => r.kind)).size).toBeGreaterThanOrEqual(3);
    // (every giver is there, and every quest has someone who gives it)
    for (const q of site.quests) expect(site.life.some((l) => l.id === q.giver && l.quest === q.id), q.id).toBe(true);
  });
});
