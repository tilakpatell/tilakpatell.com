// A duel between two students, drawn (docs/superpowers/specs/2026-12-03-
// hogwarts-spellbook-and-duels-design.md §2): its rules are the site’s duel
// pack’s (universe/online/expansions/duel/, Hogwarts’ own club rules lent
// through shared/duel.js), carried between the two browsers; this draws it
// where the two of you stand. The line runs from your chest to theirs (the
// other student as play/others.js draws them); the rules’ stage, DUEL.gap
// long, is laid along it, so a bolt takes the same time whatever the
// distance. Your wand’s keys are the duel’s while it runs, as at the club:
// 6, 7 and 8, and 1, 2 and 3 for what you carry. Each of their bolts that
// reaches your end is told to the pack (`arrive`): how it met you is the
// rules’ to say, on your own shield and ward.
//
// A duel of two others where you stand is seen too: the pack keeps each of
// their casts a moment (its view’s `seen`), and each flies here from the
// caster to whom it is cast at, as the others are drawn, heard as it goes.
// Only a sight: how it lands is theirs.
//
//   createDuelists({ scene, camera, wand, tell, cards, others, feel, rt })
//     cards(), others(): the pool the sparks go in, the other students
//   → { link(get), step(dt), state(), dispose() }
//     link(get): get() → { view (the pack’s view), act(name, …args) } or null

import * as THREE from 'three';
import { DUEL } from '../rules/duel';
import { BASE, artOf } from '../rules/arts';
import { spellById } from '../rules/spells';
import { createBolt } from './glow';
import { createArtsLook } from './artsLook';
import { createSpellSounds } from './spellSounds';

const CHEST = 1.25; // m over the feet the line runs
const KEYED = ['lumos', 'leviosa', 'alohomora']; // (keys 1, 2, 3: the spells you carry)
const SHOWN = 2.5; // m from you a Nocticula is seen
const words = (ids) => ids.map((id, i) => ` · ${i + 1} ${spellById(id)?.word ?? id}`).join('');

export function createDuelists({ scene, camera, wand = null, tell = () => {}, cards = () => null, others = () => null, feel = null, rt = null } = {}) {
  let get = null;
  let held = false;
  let t = 0;
  let was = null; // the last view drawn, to tell what changed
  let said = null; // the objective as last said
  const sent = new Set(); // bolts told to the pack as arrived
  const views = new Map(); // key → { v, spell }
  const watched = new Map(); // a seen bolt’s key → { v } (others’ duels: watch())
  const group = new THREE.Group();
  group.name = 'hogwarts-duelists';
  scene.add(group);
  const sounds = createSpellSounds(rt);
  let look = null;
  const me = new THREE.Vector3();
  const them = new THREE.Vector3();
  const along = new THREE.Vector3();
  const p = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const objective = (text) => {
    if (text === said) return;
    said = text;
    tell('objective', { id: text ? 'duel' : null, text });
  };
  const release = () => {
    if (!held) return;
    held = false;
    tell('duelkeys', { spells: null });
    wand?.take?.(null);
    wand?.setDuel?.(false);
    for (const g of views.values()) {
      group.remove(g.v.group);
      g.v.dispose();
    }
    views.clear();
    sent.clear();
    objective(null);
  };
  const take = (link, d) => {
    held = true;
    tell('duelkeys', { spells: [...d.carry] });
    wand?.setDuel?.(true);
    wand?.take?.((id) => {
      const found = d.carry[KEYED.indexOf(id)];
      const spell = found ?? (BASE.includes(id) ? id : null);
      if (!spell) return false;
      // (refused, cooling or bound: swallowed, so the wheel’s own spell doesn’t go off at the air)
      return get?.()?.act('cast', spell) ? spell : 'none';
    });
  };

  // a point on the stage, x metres from one end (yours, or theirs)
  const at = (x, mine) => {
    const k = Math.min(1, Math.max(0, x / DUEL.gap));
    return mine ? p.copy(me).lerp(them, k) : p.copy(them).lerp(me, k);
  };

  function draw(d, ms) {
    const keys = new Set(d.bolts.map((b) => b.key));
    for (const [key, g] of views) {
      if (keys.has(key)) continue;
      group.remove(g.v.group);
      g.v.dispose();
      views.delete(key);
    }
    for (const b of d.bolts) {
      const art = artOf(b.spell);
      if (!art?.bolt) continue;
      let g = views.get(b.key);
      if (!g || g.spell !== b.spell) {
        if (g) {
          group.remove(g.v.group);
          g.v.dispose();
        }
        g = { v: createBolt(art.colour), spell: b.spell };
        views.set(b.key, g);
        group.add(g.v.group);
      }
      const x = DUEL.reach + (art.bolt.speed * (ms - b.ms)) / 1000;
      // (theirs at your end: the pack is told, once; yours at theirs waits there for their word)
      if (!b.mine && x >= DUEL.gap - DUEL.reach && !sent.has(b.key)) {
        sent.add(b.key);
        get?.()?.act('arrive', b.key);
      }
      const pt = at(Math.min(x, DUEL.gap - DUEL.reach), b.mine);
      g.v.group.position.copy(pt);
      ahead.copy(b.mine ? them : me).sub(b.mine ? me : them).normalize();
      g.v.group.lookAt(along.copy(pt).add(ahead));
      const late = x > DUEL.gap + 6; // (an answer lost on the way: it goes)
      g.v.group.visible = !late;
      if (art.duel?.unseen) g.v.set(!b.mine && DUEL.gap - x < SHOWN ? 1 : 0.06);
      const pool = cards();
      if (!late && !look?.trail(b.spell, pt, ahead, t) && pool && Math.random() < 0.8) pool.spawn({ p: pt.toArray(), v: [0, 0, 0], life: 0.3, size: 0.09, colour: new THREE.Color(art.colour).multiplyScalar(2.2), grow: -0.5, drag: 0 });
    }
    // their shield, their ward, round them while it’s up (by the duel’s clock as yours has it)
    const f = d.foeLedger;
    const s = ms / 1000;
    const pool = cards();
    if (pool && f.shield != null && s - f.shield >= 0 && s - f.shield < 1 && Math.random() < 0.9) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI * 0.5;
      pool.spawn({ p: [them.x + Math.cos(a) * Math.cos(e) * 1.1, them.y - 0.35 + Math.sin(e) * 1.1, them.z + Math.sin(a) * Math.cos(e) * 1.1], v: [0, 0, 0], life: 0.25, size: 0.1, colour: new THREE.Color('#cfe6ff').multiplyScalar(1.6), drag: 0 });
    }
    ahead.copy(me).sub(them).normalize();
    if (f.ward != null && s >= f.ward && s - f.ward < 2) look?.ward('contraria', along.copy(them).setY(them.y - CHEST), ahead, 1 - (s - f.ward) / 2);
    if (f.wall != null && s >= f.wall && s - f.wall < 2) look?.ward('murus', along.copy(them).setY(them.y - CHEST), ahead, 1 - (s - f.wall) / 2);
  }

  // others’ duels where you stand: each bolt seen, from its caster toward whom it is cast at
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  function watch(seen) {
    const now = performance.now();
    const where = others()?.where;
    const live = new Set();
    for (const b of seen ?? []) {
      const art = artOf(b.spell);
      const a = where?.(b.from);
      const z = where?.(b.to);
      if (!art?.bolt || !a || !z) continue;
      from.set(a[0], a[1] + CHEST, a[2]);
      to.set(z[0], z[1] + CHEST, z[2]);
      // (down the rules' stage, as the two duelling see it: the same time whatever the distance between them)
      const x = DUEL.reach + (art.bolt.speed * (now - b.at)) / 1000;
      if (x > DUEL.gap + 1) continue; // (landed: gone)
      const span = from.distanceTo(to);
      live.add(b.key);
      let g = watched.get(b.key);
      if (!g) {
        g = { v: createBolt(art.colour) };
        watched.set(b.key, g);
        group.add(g.v.group);
        sounds.cast(spellById(b.spell));
      }
      ahead.copy(to).sub(from).normalize();
      p.copy(from).addScaledVector(ahead, (span * Math.min(x, DUEL.gap - DUEL.reach)) / DUEL.gap);
      g.v.group.position.copy(p);
      g.v.group.lookAt(along.copy(p).add(ahead));
      // (a hidden one stays faint to a bystander, as it is to the one it flies at)
      if (art.duel?.unseen) g.v.set(0.06);
      const pool = cards();
      if (!look?.trail(b.spell, p, ahead, t) && pool && Math.random() < 0.6) pool.spawn({ p: p.toArray(), v: [0, 0, 0], life: 0.3, size: 0.09, colour: new THREE.Color(art.colour).multiplyScalar(2.2), grow: -0.5, drag: 0 });
    }
    for (const [key, g] of watched) {
      if (live.has(key)) continue;
      group.remove(g.v.group);
      g.v.dispose();
      watched.delete(key);
    }
  }

  // what changed since the last frame: their casts heard, rounds, a bind on you, a price paid
  function changes(d) {
    const before = was;
    was = d;
    if (!before || before.n !== d.n) return;
    const mine = d.me;
    for (const c of d.log) {
      if (before.log.some((x) => x.side === c.side && x.i === c.i)) continue;
      if (c.side !== mine) sounds.cast(spellById(c.spell));
      else {
        const price = artOf(c.spell)?.price?.points;
        if (price) tell('points', { type: 'points', delta: -price, why: 'dark' });
      }
      if (c.backfire) {
        sounds.hit('hit');
        if (c.side === mine) {
          feel?.trauma?.(0.8);
          tell('toast', { text: 'It went off in your hand.' });
        }
      }
    }
    if (d.wins.me > before.wins.me) {
      sounds.hit('hit');
      tell('toast', { text: d.winner ? `You beat ${d.foe.name}.` : `Round to you, ${d.wins.me}–${d.wins.foe}.` });
    } else if (d.wins.foe > before.wins.foe) {
      feel?.trauma?.(0.6);
      tell('toast', { text: d.winner ? `${d.foe.name} beat you.` : `Round to ${d.foe.name}, ${d.wins.me}–${d.wins.foe}.` });
    }
    if (d.ledger.bound > before.ledger.bound) tell('toast', { text: 'Bound: nothing will come out of your wand.' });
    if (d.ledger.hushed > before.ledger.hushed) tell('toast', { text: 'Hushed: your bolts have gone cold.' });
  }

  return {
    link(fn) {
      get = typeof fn === 'function' ? fn : null;
    },
    step(dt) {
      t += dt;
      const link = get?.() ?? null;
      const d = link?.view?.duel ?? null;
      if (link?.view?.seen?.length || watched.size) {
        look ??= cards() ? createArtsLook(cards()) : null;
        watch(link?.view?.seen);
      }
      if (!d || d.phase === 'over' || d.phase === 'asking' || d.phase === 'waiting') {
        if (d?.phase === 'asking') objective(`You’ve challenged ${d.foe.name}: waiting for an answer`);
        else release();
        was = d;
        return;
      }
      look ??= cards() ? createArtsLook(cards()) : null;
      if (!held) take(link, d);
      changes(d);
      const ms = performance.now() - d.start;
      // (where the two of you stand: you under the eye, them where the others are drawn, or ahead if they aren’t)
      camera.getWorldPosition(me);
      me.y -= 1.75 - CHEST;
      const foe = others()?.where?.(d.foe.id);
      if (foe) them.set(foe[0], foe[1] + CHEST, foe[2]);
      else camera.getWorldDirection(them).multiplyScalar(DUEL.gap).add(me);
      const pausing = ms < 0 || ms < d.roundAt;
      objective(ms < 0 ? `Wands up · ${d.foe.name} · ${Math.ceil(-ms / 1000)}` : `Duel with ${d.foe.name} · round ${d.round} · you ${d.wins.me}, ${d.foe.name} ${d.wins.foe}${pausing ? ' · bow' : ''} · 6 Expelliarmus · 7 Stupefy · 8 Protego${words(d.carry)}`);
      draw(d, ms);
    },
    get active() { return held; },
    state: () => ({ held, bolts: views.size, sent: sent.size, watched: watched.size }),
    dispose() {
      release();
      for (const g of watched.values()) g.v.dispose();
      watched.clear();
      scene.remove(group);
      sounds.dispose();
    },
  };
}
