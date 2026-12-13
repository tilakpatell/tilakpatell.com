// On foot: how hard the ground's fight is, and how much the aiming is done
// for you (lane E). Seeded runs of the surface's own pure rules: its bolts at
// you (galaxy/surface/boltPlay.js's enemy on lib/combat/accuracy.js and
// lib/combat/bolt.js), the shared assist's cones (lib/combat/aim.js) and the
// lock-on's turn (galaxy/surface/surfaceLockOn.js).
//
//   npx vite-node docs/superpowers/evidence/living-cast/bench/foot.mjs [cones|lock|fight]
//
// fight: three troopers 15 m off, each firing a single bolt about every
// 1.5 s (activity.js's cool, every × 0.7 to 1.3; three shot tokens, so all
// three fire), at a person who stands still, walks one way, jinks (turns
// back every 0.6 s) or sprints one way; 120 s or till they are down (100
// health, 8 a hit, 12 a second back after 4 s without one, as scene.js's
// hurt). FOOT_PRESSURE=1 runs it with the hit budget (galaxy/surface/
// footPressure.js on lib/npc/pressure.js) in place of the scatter, as the
// surface's boltPlay.js takes it (FOOT_SCALE in place of FOOT.scale).
// lock: a touch player, a hostile 10 m off and 40° round, no hand on the
// screen for 3 s: how far the camera turned toward it on its own.

import { createBoltPlay } from '../../../../../src/components/galaxy/surface/boltPlay.js';
import { createBolts } from '../../../../../src/lib/combat/bolt.js';
import { scatter } from '../../../../../src/lib/combat/accuracy.js';
import { lead } from '../../../../../src/lib/combat/aim.js';
import { ASSIST, assist } from '../../../../../src/lib/combat/aim.js';
import { createSurfaceLockOn } from '../../../../../src/components/galaxy/surface/surfaceLockOn.js';
import { seeded } from '../../../../../src/lib/seeded.js';

const SEEDS = Number(process.env.SEEDS ?? 40);
const deg = (r) => +((r * 180) / Math.PI).toFixed(2);

function cones() {
  console.log('device  inner°  outer°  cap°   bend at 2° off  at 5°  at 10°   a body’s half-width at 10 m: 2.29°');
  for (const [k, c] of Object.entries(ASSIST)) {
    const bend = (off) => {
      const a = (off * Math.PI) / 180;
      const d = assist([Math.sin(a), 0, Math.cos(a)], [0, 0, 0], [{ a: [0, -1, 10], b: [0, 1, 10], r: 0.01 }], c);
      return deg(Math.abs(a - Math.atan2(d[0], d[2])));
    };
    console.log(`${k.padEnd(7)} ${String(deg(c.inner)).padEnd(7)} ${String(deg(c.outer)).padEnd(7)} ${String(deg(c.cap)).padEnd(6)} ${String(bend(2)).padEnd(15)} ${String(bend(5)).padEnd(6)} ${bend(10)}${c.snap ? '   (a tap: all the way within its outer cone)' : ''}`);
  }
}

function lock() {
  for (const [label, coarse, input] of [['touch, no hand', true, null], ['touch, firing', true, 'fire'], ['mouse, no hand', false, null]]) {
    const l = createSurfaceLockOn({ coarse });
    const a = (40 * Math.PI) / 180;
    const state = { phase: 'walk', cam: { yaw: 0 }, lock: { holder: { position: { x: Math.sin(a) * 10, z: Math.cos(a) * 10 } }, hostile: true, down: false } };
    for (let i = 0; i < 180; i++) l.step(state, { x: 0, z: 0 }, 1 / 60, { aiming: input === 'fire' });
    console.log(`${label.padEnd(16)} lock ${l.on ? 'on ' : 'off'}  turned ${deg(state.cam.yaw)}° of 40°`);
  }
}

// a speed along the street, and whether it turns back every 0.6 s (a jink); the rest turn only at its ends
const MOVES = {
  still: { speed: 0 },
  walk: { speed: 3.2 },
  jink: { speed: 3.2, jink: 0.6 },
  sprint: { speed: 6.4, sprint: true },
};

async function fight() {
  const pressure = process.env.FOOT_PRESSURE === '1';
  const { createFootPressure, FOOT } = pressure ? await import('../../../../../src/components/galaxy/surface/footPressure.js') : {};
  const scale = Number(process.env.FOOT_SCALE ?? FOOT?.scale ?? 1);
  console.log(`move    hits a minute   down within 120 s   median s to down${pressure ? `   (hit budget, normal, the ground’s base ${(1.2 * scale).toFixed(2)} s)` : '   (scatter)'}`);
  for (const [name, move] of Object.entries(MOVES)) {
    const rates = [];
    const downs = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = seeded(seed * 7919);
      const bolts = createBolts({ pool: 64 });
      const blaster = { solids: () => null, enemy: (from, to, spread, colour, damage, o) => bolts.fire({ from, dir: scatter([to[0] - from[0], to[1] - from[1], to[2] - from[2]], spread, o.rng, o.min), side: 'them', damage, owner: o.owner, tag: o.tag }), update: (dt, w) => bolts.step(dt, { ...w, solids: () => null }) };
      const play = createBoltPlay({ blaster, rng, boneSets: { sets: [] }, ...(pressure ? { pressure: createFootPressure('normal', { base: 1.2 * scale }) } : {}) });
      const you = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
      const troopers = [-6, 0, 6].map((x, i) => ({ id: i, x: x, z: 15, cool: 1 + rng() * 2 }));
      let health = 100;
      let hurtAt = -99;
      let hits = 0;
      let t = 0;
      let down = null;
      let way = 1;
      const dt = 1 / 60;
      while (t < 120 && down == null) {
        if (move.jink && Math.floor(t / move.jink) !== Math.floor((t - dt) / move.jink)) way = -way;
        if (Math.abs(you.x) > 30 && Math.sign(you.x) === way) way = -way; // (the street ends: they turn)
        const vx = move.speed * way;
        const vz = 0;
        you.vx = vx;
        you.vz = vz;
        you.x += vx * dt;
        for (const tr of troopers) {
          tr.cool -= dt;
          if (tr.cool > 0) continue;
          tr.cool = 1.5 * (0.7 + rng() * 0.6);
          // (led, as hostiles.js's head leads a mover it sees)
          const to = lead([you.x, 0, you.z], [vx, 0, vz], [tr.x, 0, tr.z], 90);
          play.enemy({ from: [tr.x, 1.4, tr.z], to: [to[0], to[2]], spread: 0.06, damage: 8, who: tr }, you, t);
        }
        play.step(dt, { you, boosting: Boolean(move.sprint), targets: [] }, {
          hurt: (n) => {
            hits++;
            health -= n;
            hurtAt = t;
            if (health <= 0) down = t;
          },
        });
        if (health < 100 && t - hurtAt > 4) health = Math.min(100, health + 12 * dt);
        t += dt;
      }
      rates.push((hits / t) * 60);
      if (down != null) downs.push(down);
    }
    const mean = rates.reduce((s, x) => s + x, 0) / rates.length;
    const sd = Math.sqrt(rates.reduce((s, x) => s + (x - mean) ** 2, 0) / rates.length);
    downs.sort((a, b) => a - b);
    console.log(`${name.padEnd(7)} ${mean.toFixed(1)} ± ${sd.toFixed(1)}`.padEnd(24) + `${downs.length} of ${SEEDS}`.padEnd(20) + (downs.length ? downs[Math.floor(downs.length / 2)].toFixed(1) : '–'));
  }
}

const what = process.argv[2] ?? 'all';
if (what === 'cones' || what === 'all') cones();
if (what === 'lock' || what === 'all') lock();
if (what === 'fight' || what === 'all') await fight();
