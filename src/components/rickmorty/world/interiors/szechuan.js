// Szechuan Palace, inside (../scene.js's AREA_BUILDERS; through its door on
// the town's shop row, ../town/szechuan.js): a red room under a dark beamed
// ceiling, paper lanterns over six round tables, each with its cloth, its
// lazy Susan and its teapot; a gold dragon of the site's own along the east
// wall, a fish tank by the west one; the counter across the back, its menu
// board and the kitchen's hatch behind it, and at its east end the locked
// glass case of sauce, the tired guard beside it. Its game, the sauce rush
// (../town/sauce.js), is stepped here: the case swings open, and a badge
// with a ring of patience stands over each table that calls.
//
// The guard and the diners are the cast's own figures, loaded the first
// time Morty walks in (onEntry), so the street's first frame never waits on
// them; one that won't load, or can't sit, is left out rather than drawn in
// shapes. Everything stands where ../rules.js's FURNITURE says.

import * as THREE from 'three';
import { AREAS, FURNITURE, LINKS, PEOPLE } from '../rules';
import { at } from '../kit';
import { BALL8, BOX, TAU, ceilings, doorAt, fitText, lathe, makeRoom, tiledPaint, wallLine, win, windowView } from './shell';
import { needCast, onEntry, seat } from './people';
import { attend } from '../living';
import { COUNTER, DINER_H, SAUCE_SHELF } from '../town/szechuan';
import { WORDS, calling, newSauce, sauceGoal, sauceReadout, stepSauce } from '../town/sauce';
import { bestLine, keepBest } from '../arcadeBests';

const A = AREAS.szechuan;
const H = 3.2;
const RED = 0xa8302a;
const RED_DARK = 0x6e1c18;
const GOLD = 0xe0b04a;
const WOOD = 0x3a1e14;
const CLOTH = 0xf4efe4;
const PACKET = 0xc8382a;
const OFF = { on: false, kind: null, vitals: null, line: '' };
const SIT = { back: 0.12, hips: 0.5 };

export async function buildSzechuan(kit) {
  const R = makeRoom(kit, 'szechuan');
  const m = kit.mats;
  paintCells(R);

  // ── the floor, the ceiling, the walls ──
  const floor = tiledPaint(m, 'c137-szechuan-carpet', 128, 1.6, (g, w, h) => {
    g.fillStyle = '#7a1f1b';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#8c2a22';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 32 + 4, j * 32 + 4, 24, 24);
    g.fillStyle = '#a8702e';
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 32 + 16;
        const y = j * 32 + 16;
        g.beginPath();
        g.moveTo(x, y - 4);
        g.lineTo(x + 4, y);
        g.lineTo(x, y + 4);
        g.lineTo(x - 4, y);
        g.closePath();
        g.fill();
      }
  });
  R.tiled.add(BOX, floor, at((A.x0 + A.x1) / 2, -0.05, (A.z0 + A.z1) / 2, 0, A.x1 - A.x0 + 0.4, 0.1, A.z1 - A.z0 + 0.4));
  ceilings(R, [[A.x0 - 0.2, A.x1 + 0.2, A.z0 - 0.2, A.z1 + 0.2]], H, 0x4a1612);
  const F = R.fixed;
  const wall = { color: RED, dado: [0.95, WOOD], skirt: 0x2a140e, crown: GOLD, h: H };
  const exit = LINKS.find((l) => l.id === 'szechuan-exit');
  // the shopfront, south: the glass door and a window either side on the town
  wallLine(R, F, [A.x0 - 0.2, A.z1], [A.x1 + 0.2, A.z1], { ...wall, into: [0, -1] }, [
    win(exit.x - 4.6, 2.6, 0.95, 1.6, 'town0', { bars: [3, 1], frame: GOLD }),
    doorAt(exit.x, { w: 1.5, color: 0x9cc6d8, trim: GOLD, glass: 'doorglass', panels: false }),
    win(exit.x + 4.6, 2.6, 0.95, 1.6, 'town1', { bars: [3, 1], frame: GOLD }),
  ]);
  // the back wall, north, the kitchen's door in it east of the counter's end
  wallLine(R, F, [A.x0 - 0.2, A.z0], [A.x1 + 0.2, A.z0], { ...wall, into: [0, 1] }, [doorAt(A.x1 - 1.4, { w: 0.95, color: 0x8a1e1a, trim: GOLD, glass: 'porthole', panels: false })]);
  wallLine(R, F, [A.x0, A.z0 - 0.2], [A.x0, A.z1 + 0.2], { ...wall, into: [1, 0] });
  wallLine(R, F, [A.x1, A.z0 - 0.2], [A.x1, A.z1 + 0.2], { ...wall, into: [-1, 0] });
  // the beams across the ceiling, gold-edged
  const top = R.frame(0, 0, 0, { list: 'fixed' });
  for (let z = A.z0 + 2; z < A.z1; z += 2.4) top.box(WOOD, (A.x0 + A.x1) / 2, H - 0.22, z, A.x1 - A.x0, 0.22, 0.24).box(GOLD, (A.x0 + A.x1) / 2, H - 0.24, z, A.x1 - A.x0, 0.03, 0.26);

  // the back wall's pictures: the menu board over the counter, the hatch, the name
  const nw = R.fixed((A.x0 + A.x1) / 2, A.z0, 0);
  nw.box(0x1e1612, -1.6, 1.55, 0.03, 3.4, 1.0, 0.05).decal('menu', -1.6, 2.05, 0.06, 3.3, 0.92);
  nw.box(WOOD, 1.6, 1.15, 0.02, 2.2, 0.08, 0.36).decal('hatch', 1.6, 1.62, 0.025, 2.0, 0.9, { bright: true });
  nw.box(WOOD, 1.6, 2.07, 0.02, 2.2, 0.08, 0.08);
  nw.decal('name', 0, 2.82, 0.03, 4.4, 0.5);
  // the dragon along the east wall; a scroll and the tank on the west
  R.fixed(A.x1, (A.z0 + A.z1) / 2 + 0.6, -Math.PI / 2).box(WOOD, 0, 1.15, 0.02, 6.4, 1.9, 0.04).decal('dragon', 0, 2.1, 0.045, 6.2, 1.75);
  R.fixed(A.x0, 1003.4, Math.PI / 2).box(WOOD, 0, 1.2, 0.02, 1.1, 1.6, 0.03).decal('scroll', 0, 2.0, 0.04, 1.0, 1.5);

  // ── the counter, the tables and chairs, the vases, the tank ──
  for (const it of FURNITURE.filter((f) => f.area === 'szechuan')) {
    if (it.kind === 'sz-counter') counter(R, it);
    else if (it.kind === 'sz-table') table(R, it);
    else if (it.kind === 'sz-chair') chair(R, it);
    else if (it.kind === 'sz-vase') vase(R, it);
    else if (it.kind === 'sz-tank') tank(R, it);
  }
  const fish = fishIn(R, FURNITURE.find((f) => f.id === 'sz-tank'));
  const lid = caseDoor(R);

  // ── the lanterns: one over each table, two by the door ──
  const tables = FURNITURE.filter((f) => f.kind === 'sz-table');
  for (const t of tables) lantern(top, t.x, t.z, 2.78, 0.26);
  for (const dx of [-2.4, 2.4]) lantern(top, exit.x + dx, A.z1 - 1.2, 2.8, 0.2);

  // ── the badges over the tables that call, and a packet set down on each served ──
  const badges = new Map(tables.map((t) => [t.id, badge(R, t)]));
  const served = new Map(tables.map((t) => [t.id, packetOn(R, t)]));

  // ── the people, once he's first in: the guard behind the counter, a diner at each table ──
  onEntry(R, () => {
    const p = people(R).catch(() => {});
    kit.track?.(p);
  });

  // ── the rush ──
  let rush = newSauce((Math.random() * 1e9) | 0);
  let asked = false;
  let here = null;
  const say = (state, text, extra) => state.emit?.('note', { area: 'szechuan', text, ...extra });
  const update = (t, dt, state) => {
    const mo = state.morty;
    here = state.area === 'szechuan' && mo ? { x: mo.x, z: mo.z } : null;
    rush = stepSauce(rush, { start: asked, at: here }, dt);
    asked = false;
    for (const e of rush.events) {
      if (e.type === 'start') say(state, e.again ? WORDS.again : WORDS.start, { sound: 'gadget', after: true });
      else if (e.type === 'took') say(state, WORDS.took(e.n), { sound: 'gadget' });
      else if (e.type === 'served') {
        say(state, WORDS.served(e.n), { sound: 'seed' });
        served.get(e.id).show(t);
      } else if (e.type === 'riot') {
        say(state, WORDS.riot(e.n), { bad: true, sound: 'splat' });
        badges.get(e.id).riot(t);
      } else if (e.type === 'won') {
        // (its time kept on the arcade's board, and said with the win)
        const kept = keepBest('sauce', e.t);
        say(state, `${WORDS.won(e.spare)} ${bestLine('sauce', kept)}`.trim(), { sound: 'seed' });
        if (!(state.done ?? []).includes('sauce')) state.emit?.('done', { area: 'szechuan', task: 'sauce' });
      } else if (e.type === 'lost') say(state, e.late ? WORDS.late(e.served) : WORDS.lost(e.served), { bad: true, sound: 'timeUp' });
    }
    // the badges: shown over the tables calling, their rings running down
    const now = new Map(calling(rush).map((c) => [c.id, c]));
    for (const [id, b] of badges) b.set(now.get(id) ?? null, t);
    for (const p of served.values()) p.tick(t);
    lid.open(rush.phase === 'run', dt);
    fish(t);
  };

  const built = R.build({ light: { sun: [0xffe4c8, 0.5], hemi: [0xfff0e0, 0x8a4a3a, 1.8], fog: null, background: 0x140a08 }, update });
  return {
    ...built,
    actions: {
      // the guard, asked: the case opens and the rush starts (again, once one's over)
      sauce: () => (asked = true),
      meter: () => (rush.phase === 'run' ? sauceReadout(rush) : OFF),
      // where the map's marker goes while it runs
      rushGoal: () => sauceGoal(rush),
      rush: () => ({ phase: rush.phase, served: rush.served, riots: rush.riots, held: rush.held, calls: rush.calls.length, t: rush.t }),
      ...(import.meta.env.DEV && { setSauce: (patch) => (rush = { ...rush, ...patch }) }),
    },
  };
}

// ── the people ──

async function people(R) {
  const kit = R.kit;
  const guard = PEOPLE.find((p) => p.id === 'sz-guard');
  const diners = PEOPLE.filter((p) => p.area === 'szechuan' && p.sits);
  const kinds = [...new Set(diners.map((p) => p.who))];
  try {
    const need = kit.need ? kit.need([guard.who, ...kinds], { clips: ['idle', 'walk', 'sit'] }) : needCast(kit, [guard.who, ...kinds]);
    await Promise.race([need, new Promise((done) => setTimeout(done, 15000))]);
  } catch {
    /* whoever loaded */
  }
  // the guard, standing in his idle, his head on Morty when he comes up
  const g = kit.cast?.make?.(guard.who) ?? null;
  if (g) {
    g.group.scale.setScalar(1.9 / g.height);
    g.group.position.set(guard.x, 0, guard.z);
    g.group.rotation.y = guard.face + Math.PI / 2;
    R.group.add(g.group);
    const b = {};
    R.tick((t, dt, state) => {
      g.update(t, 0, 0, { dt });
      attend(g, b, guard.id, t, state, { y: 0, near: 3 });
    });
  }
  for (const p of diners) {
    const c = kit.cast?.make?.(p.who) ?? null;
    // (sat in its own clip or the library's; left out if it can't sit)
    await seat(R, c, { x: p.x, z: p.z - SIT.back, face: p.face, id: p.id }, { h: DINER_H[p.who] ?? 1.8, seatY: SIT.hips });
  }
}

// ── the furniture ──

// the counter: red lacquer, gold trim, a dark top; the till, a bell, menus,
// a waving cat; and at its east end the locked glass case of sauce packets
function counter(R, it) {
  const f = R.frame(it.x, it.z, it.turn);
  const { w, d, h } = it;
  f.box(RED_DARK, 0, 0, 0, w, h - 0.06, d).box(GOLD, 0, 0.1, d / 2 + 0.005, w, 0.05, 0.01).box(GOLD, 0, h - 0.2, d / 2 + 0.005, w, 0.05, 0.01);
  for (let i = 0; i < 6; i++) f.box(0x8a2420, -w / 2 + 0.75 + i * ((w - 1.5) / 5), 0.2, d / 2 + 0.008, 0.9, h - 0.46, 0.01);
  f.box(WOOD, 0, h - 0.06, 0.03, w + 0.08, 0.06, d + 0.12);
  const y = h;
  // the till and its bell
  f.box(0x4a4f56, -2.6, y, -0.05, 0.42, 0.22, 0.34).box(0x2a2a2e, -2.6, y + 0.22, -0.1, 0.38, 0.12, 0.02, 0, -0.5);
  f.cyl(0xd8b25a, -1.9, y, 0.12, 0.06, 0.01).ball(0xd8b25a, -1.9, y + 0.04, 0.12, 0.05, 0.6);
  // a waving cat: white, a red collar, a gold bell
  f.cyl(0xf6f2ea, -3.6, y, 0, 0.08, 0.16).ball(0xf6f2ea, -3.6, y + 0.22, 0, 0.08).cyl(0xc8262c, -3.6, y + 0.15, 0, 0.082, 0.02).ball(GOLD, -3.6, y + 0.15, 0.08, 0.02);
  f.box(0xf6f2ea, -3.53, y + 0.2, 0, 0.04, 0.12, 0.04, 0, 0, -0.3);
  // menus in a stand, chopsticks in a pot
  f.box(0xc8262c, -1.2, y, 0.14, 0.24, 0.3, 0.04, 0, 0.1).box(GOLD, -1.15, y, 0.16, 0.24, 0.3, 0.04, 0, 0.1);
  f.cyl(0x2a3a5a, -0.5, y, 0.05, 0.06, 0.14);
  for (let i = 0; i < 6; i++) f.cyl(0xd8b48a, -0.5 + Math.cos(i) * 0.025, y + 0.1, 0.05 + Math.sin(i) * 0.025, 0.006, 0.18);
  // the sauce case: a gold frame round glass, three shelves of packets
  const u = SAUCE_SHELF.x - it.x;
  f.box(GOLD, u, y, -0.05, 1.5, 0.05, 0.5);
  for (const s of [-1, 1]) f.box(GOLD, u + s * 0.73, y + 0.05, -0.05, 0.04, 0.62, 0.5);
  f.box(GOLD, u, y + 0.67, -0.05, 1.5, 0.04, 0.5).box(GOLD, u, y + 0.05, -0.29, 1.5, 0.62, 0.02);
  for (const [k, yy] of [0.07, 0.27, 0.47].entries()) {
    f.box(0xe8e2d4, u, y + yy, -0.05, 1.42, 0.015, 0.44);
    for (let i = 0; i < 9; i++) f.box(k === 1 ? 0xb02a20 : PACKET, u - 0.6 + i * 0.15, y + yy + 0.015, -0.05 + ((i % 2) - 0.5) * 0.12, 0.11, 0.015 + 0.012 * (i % 3), 0.08, 0.2 * (i % 3) - 0.2);
  }
  f.glow(BOX, 0xfff4d8, 0.5, u, y + 0.64, -0.05, 0, 1.4, 0.02, 0.4);
  f.decal('casesign', u, y + 0.8, 0.2, 0.9, 0.22);
}

// the case's glass front: hinged along its top, lifted out and up over the
// counter's edge while a rush runs, as a shop's cake case opens
function caseDoor(R) {
  const hinge = new THREE.Group();
  hinge.position.set(SAUCE_SHELF.x, COUNTER.h + 0.69, COUNTER.z - 0.05 + 0.25);
  const glass = new THREE.Mesh(BOX, R.own(new THREE.MeshBasicMaterial({ color: 0xbfe6f2, transparent: true, opacity: 0.28, depthWrite: false })));
  glass.scale.set(1.42, 0.62, 0.012);
  glass.position.set(0, -0.31, 0);
  const lock = new THREE.Mesh(BOX, R.kit.mats.toon(GOLD));
  lock.scale.set(0.07, 0.05, 0.03);
  lock.position.set(0, -0.58, 0.015);
  hinge.add(glass, lock);
  R.add(hinge, { ink: false });
  let k = 0;
  return {
    open(on, dt) {
      k = THREE.MathUtils.clamp(k + (on ? dt : -dt) * 2.2, 0, 1);
      hinge.rotation.x = -k * 1.35;
    },
  };
}

// a round table under a white cloth: a lazy Susan of glass on it, a teapot,
// two bowls, chopsticks and the chilli oil
function table(R, it) {
  const f = R.frame(it.x, it.z, 0);
  const r = it.w / 2;
  const h = it.h;
  f.cyl(WOOD, 0, 0, 0, 0.26, 0.04).cyl(WOOD, 0, 0.04, 0, 0.06, h - 0.3);
  f.cyl(CLOTH, 0, h - 0.3, 0, r + 0.04, 0.28).cyl(CLOTH, 0, h - 0.03, 0, r + 0.02, 0.03);
  f.cyl(0xcfe8ee, 0, h, 0, 0.32, 0.018).cyl(0x8a9aa0, 0, h - 0.002, 0, 0.06, 0.006);
  // the teapot: white and blue, a lid and a spout
  f.part(lathe([[0, 0], [0.09, 0.01], [0.11, 0.06], [0.09, 0.11], [0.04, 0.13], [0, 0.14]], 14), 0xf4f4f0, 0, h + 0.018, 0);
  f.cyl(0x2a4a8a, 0, h + 0.07, 0, 0.112, 0.02).ball(0x2a4a8a, 0, h + 0.16, 0, 0.022);
  f.cyl(0xf4f4f0, 0.1, h + 0.07, 0, 0.016, 0.08, 0, -0.9);
  // a bowl and chopsticks at each place, north and south
  for (const s of [-1, 1]) {
    f.part(lathe([[0, 0], [0.04, 0], [0.07, 0.03], [0.075, 0.05]], 12), 0xf4f4f0, -0.18, h, s * 0.42).cyl(0x2a4a8a, -0.18, h + 0.045, s * 0.42, 0.073, 0.008);
    f.box(0xd8b48a, 0.05, h, s * 0.42, 0.012, 0.01, 0.24, 0.1).box(0xd8b48a, 0.08, h, s * 0.42, 0.012, 0.01, 0.24, 0.05);
  }
  // the chilli oil and the soy, on the Susan
  f.cyl(0xc8301e, 0.18, h + 0.018, -0.1, 0.03, 0.08).cyl(0x2a1a10, 0.2, h + 0.018, 0.08, 0.028, 0.11);
}

// a dark wood chair, a red cushion, a back with a round gold boss
function chair(R, it) {
  const f = R.frame(it.x, it.z, it.turn);
  const s = 0.21;
  for (const [a, b] of [
    [-s, -s],
    [s, -s],
    [-s, s],
    [s, s],
  ])
    f.box(WOOD, a, 0, b, 0.045, 0.44, 0.045);
  f.box(WOOD, 0, 0.42, 0, 0.48, 0.04, 0.46).box(RED, 0, 0.46, 0.02, 0.44, 0.05, 0.4);
  f.box(WOOD, -s, 0.46, -s, 0.045, it.h - 0.46, 0.045).box(WOOD, s, 0.46, -s, 0.045, it.h - 0.46, 0.045);
  f.box(WOOD, 0, it.h - 0.1, -s, 0.48, 0.08, 0.04).box(WOOD, 0, 0.62, -s, 0.12, 0.26, 0.03);
  f.cyl(GOLD, 0, 0.75, -s + 0.02, 0.05, 0.01, Math.PI / 2);
}

// a tall vase, blue on white, on a wooden stand
function vase(R, it) {
  const f = R.frame(it.x, it.z, it.turn);
  f.cyl(WOOD, 0, 0, 0, 0.26, 0.12);
  f.part(lathe([[0, 0], [0.14, 0], [0.24, 0.22], [0.26, 0.45], [0.18, 0.72], [0.1, 0.86], [0.13, 0.98], [0.12, 1.0]], 18), 0xf4f4f0, 0, 0.12, 0);
  for (const y of [0.32, 0.55]) f.cyl(0x2a4a8a, 0, 0.12 + y, 0, 0.255, 0.05);
  f.cyl(0x2a4a8a, 0, 0.12 + 0.94, 0, 0.13, 0.04);
}

// the fish tank: a dark cabinet, glass lit blue, weed and stones in it
function tank(R, it) {
  const f = R.frame(it.x, it.z, 0);
  const { w, d, h } = it;
  f.box(WOOD, 0, 0, 0, w, 0.72, d).box(GOLD, 0, 0.7, 0, w + 0.02, 0.03, d + 0.02);
  f.glow(BOX, 0x4aa6d8, 0.55, 0, 0.73 + (h - 0.82) / 2, 0, 0, w - 0.04, h - 0.86, d - 0.04);
  f.box(WOOD, 0, h - 0.08, 0, w + 0.02, 0.08, d + 0.02).glow(BOX, 0xeaf8ff, 1.2, 0, h - 0.09, 0, 0, w - 0.1, 0.01, d - 0.1);
  for (let i = 0; i < 7; i++) f.ball(i % 2 ? 0xd8c8a8 : 0x9a8a72, ((i % 3) - 1) * 0.15, 0.76, -d / 2 + 0.2 + i * 0.28, 0.06, 0.5);
  for (let i = 0; i < 4; i++) f.cyl(0x3a8a3a, ((i % 2) - 0.5) * 0.2, 0.76, -d / 2 + 0.35 + i * 0.5, 0.02, 0.32 + (i % 3) * 0.08);
}

// the tank's fish, swimming its length and back: a tick(t)
function fishIn(R, it) {
  const mat = R.kit.mats.toon(0xff8a2a);
  const list = [0, 1, 2, 3].map((i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(BALL8, mat);
    body.scale.set(0.05, 0.06, 0.12);
    const tail = new THREE.Mesh(BOX, mat);
    tail.scale.set(0.01, 0.06, 0.04);
    tail.position.z = -0.08;
    g.add(body, tail);
    R.add(g, { ink: false });
    return { g, k: i * 1.7, y: 0.95 + (i % 2) * 0.22 + i * 0.04, speed: 0.35 + i * 0.07 };
  });
  return (t) => {
    for (const f of list) {
      const s = Math.sin(t * f.speed + f.k);
      f.g.position.set(it.x + Math.sin(t * 1.3 + f.k) * 0.12, f.y + Math.sin(t * 0.9 + f.k) * 0.04, it.z + s * (it.d / 2 - 0.2));
      f.g.rotation.y = Math.cos(t * f.speed + f.k) >= 0 ? 0 : Math.PI;
    }
  };
}

// a paper lantern on a cord, its light inside, gold caps top and bottom
function lantern(f, x, z, y, r) {
  f.cyl(0x2a140e, x, y + r * 1.2, z, 0.008, H - y - r * 1.2);
  f.part(lathe([[0, -r * 0.95], [r * 0.55, -r * 0.85], [r, -r * 0.3], [r, r * 0.3], [r * 0.55, r * 0.85], [0, r * 0.95]], 14), 0xd8382a, x, y, z);
  f.cyl(GOLD, x, y + r * 0.85, z, r * 0.45, r * 0.18).cyl(GOLD, x, y - r * 1.03, z, r * 0.45, r * 0.18);
  f.cyl(0xe0b04a, x, y - r * 1.4, z, 0.01, r * 0.35);
  f.glow(BALL8, 0xffc070, 1.5, x, y, z, 0, r * 1.2);
}

// ── the game's marks ──

// a badge over a table: a packet on a round card and a ring round it that
// runs down with the diner's patience, green to red; a riot flashes it red.
// set(call | null, t) shows or hides it; riot(t) flashes it.
const STEPS = 24;
function badge(R, t) {
  const W = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const g = canvas.getContext('2d');
  const tex = R.own(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(R.own(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true })));
  sprite.scale.setScalar(0.62);
  sprite.position.set(t.x, 1.95, t.z + 0.15);
  sprite.visible = false;
  R.add(sprite, { ink: false });
  let drawn = null;
  let riotAt = -9;
  const draw = (key, share, angry) => {
    if (key === drawn) return;
    drawn = key;
    g.clearRect(0, 0, W, W);
    const c = W / 2;
    g.fillStyle = angry ? '#c8262c' : '#fff8ec';
    g.beginPath();
    g.arc(c, c, 44, 0, TAU);
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#2a140e';
    g.stroke();
    if (angry) {
      fitText(g, '!', c, c + 2, 60, 64, { color: '#fff8ec' });
    } else {
      // the packet: red, a gold band, torn top
      g.fillStyle = '#c8382a';
      g.fillRect(c - 18, c - 22, 36, 44);
      g.fillStyle = '#e0b04a';
      g.fillRect(c - 18, c - 4, 36, 10);
      g.strokeStyle = '#2a140e';
      g.lineWidth = 3;
      g.strokeRect(c - 18, c - 22, 36, 44);
    }
    // the ring of patience
    if (!angry) {
      g.lineWidth = 10;
      g.strokeStyle = 'rgba(42,20,14,0.35)';
      g.beginPath();
      g.arc(c, c, 56, 0, TAU);
      g.stroke();
      g.strokeStyle = share > 0.5 ? '#5ac85a' : share > 0.25 ? '#f2b23a' : '#e8402e';
      g.beginPath();
      g.arc(c, c, 56, -Math.PI / 2, -Math.PI / 2 + TAU * share);
      g.stroke();
    }
    tex.needsUpdate = true;
  };
  return {
    set(call, now) {
      if (now - riotAt < 1.4) {
        sprite.visible = true;
        draw('riot', 0, true);
        sprite.position.y = 1.95 + Math.abs(Math.sin(now * 18)) * 0.05;
        return;
      }
      sprite.visible = !!call;
      if (!call) return;
      const share = Math.max(0, call.left / call.of);
      draw(`call${Math.ceil(share * STEPS)}`, Math.ceil(share * STEPS) / STEPS, false);
      // (a bob, quicker as it runs out)
      sprite.position.y = 1.95 + Math.sin(now * (3 + (1 - share) * 6)) * 0.04;
    },
    riot(now) {
      riotAt = now;
    },
  };
}

// a packet set down on a table's Susan when it's served, there a while
function packetOn(R, t) {
  const g = new THREE.Group();
  const p = new THREE.Mesh(BOX, R.kit.mats.toon(PACKET));
  p.scale.set(0.12, 0.02, 0.08);
  const band = new THREE.Mesh(BOX, R.kit.mats.toon(GOLD));
  band.scale.set(0.122, 0.021, 0.02);
  g.add(p, band);
  g.position.set(t.x - 0.08, t.h + 0.03, t.z - 0.16);
  g.rotation.y = 0.5;
  g.visible = false;
  R.add(g, { ink: false });
  let at0 = null;
  return {
    show(now) {
      at0 = now;
    },
    tick(now) {
      g.visible = at0 != null && now - at0 < 8;
    },
  };
}

// ── paint ──

function paintCells(R) {
  for (let i = 0; i < 2; i++) R.cell(`town${i}`, 160, 96, windowView(41 + i, { house: true }));
  R.cell('menu', 384, 108, (g, w, h) => {
    g.fillStyle = '#1e1612';
    g.fillRect(0, 0, w, h);
    fitText(g, 'SZECHUAN PALACE', w / 2, 15, w - 40, 20, { color: '#e0b04a', font: 'Georgia, serif' });
    const items = [
      ['SZECHUAN SAUCE', 'ONE A TABLE'],
      ['CRISPY CHILLI BEEF', '8.50'],
      ['MAPO TOFU', '7.20'],
      ['DAN DAN NOODLES', '6.80'],
      ['KUNG PAO CHICKEN', '8.20'],
      ['EGG FRIED RICE', '3.40'],
      ['PRAWN CRACKERS', '2.10'],
    ];
    g.font = '10px sans-serif';
    for (const [i, [name, price]] of items.entries()) {
      const col = i < 4 ? 0 : 1;
      const row = i < 4 ? i : i - 4;
      const x = 22 + col * 186;
      const y = 40 + row * 17;
      g.fillStyle = i === 0 ? '#ff7a5a' : '#efe6d4';
      g.textAlign = 'left';
      g.fillText(name, x, y);
      g.textAlign = 'right';
      g.fillText(price, x + 160, y);
    }
  });
  R.cell('hatch', 192, 88, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5a3a22');
    gr.addColorStop(1, '#2a1a10');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // the kitchen beyond: a range, steam, woks on hooks
    g.fillStyle = '#8a8f96';
    g.fillRect(10, h - 30, w - 20, 30);
    g.fillStyle = '#1e1e22';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.ellipse(40 + i * 56, h - 30, 22, 7, 0, 0, Math.PI);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(30 + i * 34, h - 48 - (i % 2) * 10, 14, 0, TAU);
      g.fill();
    }
    g.strokeStyle = '#3a3a3e';
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(30 + i * 44, 16, 12, 0, Math.PI);
      g.stroke();
    }
  });
  R.cell('name', 320, 40, (g, w, h) => {
    g.fillStyle = '#6e1c18';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e0b04a';
    g.lineWidth = 3;
    g.strokeRect(3, 3, w - 6, h - 6);
    fitText(g, 'SZECHUAN PALACE', w / 2, h / 2 + 1, w - 30, 24, { color: '#e0b04a', font: 'Georgia, serif' });
  });
  R.cell('casesign', 160, 40, (g, w, h) => {
    g.fillStyle = '#fff8ec';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8262c';
    g.lineWidth = 3;
    g.strokeRect(2, 2, w - 4, h - 4);
    fitText(g, 'SAUCE · ONE A TABLE', w / 2, h / 2 + 1, w - 16, 16, { color: '#c8262c' });
  });
  R.cell('doorglass', 64, 128, (g, w, h) => {
    g.fillStyle = '#bfe0ea';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(8, 10, 6, h - 20);
    fitText(g, 'OPEN', w / 2, h * 0.3, w - 12, 14, { color: '#c8262c' });
  });
  R.cell('porthole', 64, 64, (g, w, h) => {
    g.fillStyle = '#8a1e1a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#cfe8ee';
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.36, 0, TAU);
    g.fill();
    g.strokeStyle = '#e0b04a';
    g.lineWidth = 4;
    g.stroke();
  });
  R.cell('dragon', 512, 144, drawDragon);
  R.cell('scroll', 96, 144, (g, w, h) => {
    g.fillStyle = '#f2ead6';
    g.fillRect(0, 0, w, h);
    // mountains in washes of grey, a red sun
    g.fillStyle = '#c8262c';
    g.beginPath();
    g.arc(w * 0.7, h * 0.22, 9, 0, TAU);
    g.fill();
    for (const [k, c] of [
      [0.62, '#9a9a94'],
      [0.75, '#6a6a66'],
      [0.88, '#3a3a38'],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, h * k - Math.abs(Math.sin(x * 0.07 + k * 9)) * 26);
      g.lineTo(w, h);
      g.fill();
    }
  });
}

// the dragon: the site's own, a long gold body in loops across a red ground,
// its scales in rows of darker gold, a round head with whiskers and horns,
// clouds about it
function drawDragon(g, w, h) {
  g.fillStyle = '#7a1c18';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e0b04a';
  g.lineWidth = 3;
  g.strokeRect(5, 5, w - 10, h - 10);
  // clouds
  g.strokeStyle = 'rgba(240,210,150,0.45)';
  g.lineWidth = 3;
  for (const [x, y] of [
    [70, 30],
    [210, 110],
    [330, 34],
    [440, 112],
  ])
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(x + i * 14, y, 9, Math.PI, 0);
      g.stroke();
    }
  // the body: a wave from the tail (west) to the head (east)
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const s = i / 60;
    pts.push([40 + s * 380, h / 2 + Math.sin(s * TAU * 1.5) * 34 * (0.4 + s * 0.6)]);
  }
  const body = (lw, color) => {
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  body(26, '#2a140e');
  body(21, '#e8b84a');
  // the scales and the spines
  g.fillStyle = '#b8862a';
  for (let i = 2; i < 60; i += 2) {
    const [x, y] = pts[i];
    g.beginPath();
    g.arc(x, y + 2, 4, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = '#c8262c';
  for (let i = 3; i < 58; i += 3) {
    const [x, y] = pts[i];
    const [x2, y2] = pts[i + 1];
    const a = Math.atan2(y2 - y, x2 - x) - Math.PI / 2;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
    g.lineTo(x + Math.cos(a) * 17 + Math.cos(a + Math.PI / 2) * 3, y + Math.sin(a) * 17);
    g.lineTo(x2 + Math.cos(a) * 9, y2 + Math.sin(a) * 9);
    g.fill();
  }
  // four legs, three claws each
  g.strokeStyle = '#2a140e';
  g.lineWidth = 3;
  for (const i of [14, 26, 40, 50]) {
    const [x, y] = pts[i];
    g.fillStyle = '#e8b84a';
    g.beginPath();
    g.moveTo(x - 4, y + 6);
    g.lineTo(x + 6, y + 24);
    g.lineTo(x + 12, y + 22);
    g.lineTo(x + 6, y + 6);
    g.fill();
    g.stroke();
    for (let c = 0; c < 3; c++) {
      g.beginPath();
      g.moveTo(x + 6 + c * 3, y + 24);
      g.lineTo(x + 4 + c * 4, y + 30);
      g.stroke();
    }
  }
  // the head
  const [hx, hy] = pts[60];
  g.fillStyle = '#e8b84a';
  g.beginPath();
  g.ellipse(hx + 26, hy - 4, 32, 22, 0.1, 0, TAU);
  g.fill();
  g.stroke();
  g.beginPath();
  g.ellipse(hx + 52, hy + 4, 18, 11, 0, 0, TAU);
  g.fill();
  g.stroke();
  // the eye, the nostril, the teeth
  g.fillStyle = '#fff8ec';
  g.beginPath();
  g.arc(hx + 30, hy - 10, 7, 0, TAU);
  g.fill();
  g.fillStyle = '#2a140e';
  g.beginPath();
  g.arc(hx + 32, hy - 10, 3.5, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(hx + 62, hy, 2.5, 0, TAU);
  g.fill();
  g.fillStyle = '#fff8ec';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(hx + 40 + i * 6, hy + 12);
    g.lineTo(hx + 43 + i * 6, hy + 18);
    g.lineTo(hx + 46 + i * 6, hy + 12);
    g.fill();
  }
  // the horns, the whiskers
  g.strokeStyle = '#c8262c';
  g.lineWidth = 4;
  for (const dx of [8, 22]) {
    g.beginPath();
    g.moveTo(hx + dx, hy - 22);
    g.quadraticCurveTo(hx + dx - 14, hy - 44, hx + dx - 28, hy - 40);
    g.stroke();
  }
  g.strokeStyle = '#2a140e';
  g.lineWidth = 2;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hx + 62, hy + 4);
    g.bezierCurveTo(hx + 80, hy + 4 + s * 10, hx + 70, hy + 30 + s * 6, hx + 90, hy + 26 + s * 14);
    g.stroke();
  }
  // a pearl ahead of it
  g.fillStyle = '#fff4d8';
  g.beginPath();
  g.arc(w - 30, h / 2 - 18, 10, 0, TAU);
  g.fill();
  g.strokeStyle = '#e0b04a';
  g.stroke();
}

