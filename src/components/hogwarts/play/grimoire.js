// The spells you find, composed (rules/grimoire.js; docs/superpowers/specs/
// 2026-12-03-hogwarts-spellbook-and-duels-design.md §1): in the room you go
// into, each spell hidden there and not yet found is a loose page hanging in
// the air where its row says, turning slowly with a faint glow in the
// spell’s colour, a thing to use for the rooms’ host (E Read · A loose page),
// as play/cards.js lays the cards. On the grounds a spell is found by being
// at its place at its hour (the forest’s edge after dark, wand lit; the stone
// circle at dusk); in the library, by the chained book opened after curfew
// (the room’s 'restricted' word).
//
// The moment is small: the page’s line in the bubble, under the spell’s
// name; a whisper and two low notes; the wand’s light its colour for a few
// seconds. What’s found is kept in tp-hogwarts (`grimoire`, and the duelling
// club’s record under `duels`), and the site’s achievements are told
// ('achievement': rules/unlocks.js’s firstFinds, 'hp-club-dark').
//
// Duels between students (the design’s §2) are composed here too: the
// spellbook’s carried spells and the hour go to the duel pack as its kit, the
// title the achievements have opened with them; play/duelists.js draws a
// duel; and one over is kept in the record (`duels.players`) and earns what
// it earns (rules/unlocks.js’s afterDuel).
//
//   createGrimoire({ rt, saves, tell, wand, room, where, hours, scene, camera, feel, cards, others, house })
//     room(): the rooms’ host’s room object, or null; where(): { room (its id
//     or null), x, z, lit }; hours(): the world’s hours; cards(), others():
//     the spark pool and the other students, for a duel’s drawing
//   → { hear(type, data), step(dt), view(), carried(), night(), carry(ids),
//       dress({ light, finish }, unlocked), find(id), kit(), duel(get),
//       duelled(result), duelists, dispose() }
//   hears: 'room' (a room gone into: its pages laid), 'restricted', 'club'
//     ({ won, dark }: the duelling club’s duel over)
//   tells: 'line', 'found' { id }, 'achievement', 'grimoire' (the view, as it changes)

import * as THREE from 'three';
import { disposePages, pageGeometry, pageMaterial } from './page';
import { book, carried, carry as carryRule, find as findRule, finds, foundById, grimoireOf, isNight, spotFor, spotsIn } from '../rules/grimoire';
import { afterDuel, finishOf, firstFinds, isOpen, lightOf, titleOf } from '../rules/unlocks';
import { createDuelists } from './duelists';
import { placeAt } from '../rules/places';
import { readSave, writeSave } from './school';
import { createSpellSounds } from './spellSounds';

const LIFT = 1.05; // m over the floor the page hangs
const LABEL = 'A loose page';
const LOOK_EVERY = 0.5; // s between looks round the grounds
const TINT = 5; // s the wand’s light is the spell’s colour

const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const playersOf = (d) => {
  const p = d?.players ?? {};
  return { won: count(p.won), lost: count(p.lost), streak: count(p.streak), best: count(p.best) };
};
const clubOf = (d) => {
  const c = d?.club ?? {};
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
  return { won: n(c.won), lost: n(c.lost) };
};

export function createGrimoire({ rt = null, saves = null, tell = () => {}, wand = null, room = () => null, where = () => ({}), hours = () => 12, scene = null, camera = null, feel = null, cards = () => null, others = () => null, house = () => null } = {}) {
  const sounds = createSpellSounds(rt);
  const save = readSave(saves);
  let g = grimoireOf(save.grimoire);
  let duels = { ...(save.duels && typeof save.duels === 'object' ? save.duels : {}), club: clubOf(save.duels) };
  duels.players = playersOf(duels);
  const seenDuels = new Set(); // (a result told once)
  const duelists = scene && camera ? createDuelists({ scene, camera, wand, tell, cards, others, feel, rt }) : null;
  let unlocked = [];
  let shown = []; // [{ id, mesh, y, glow }]
  const mote = new THREE.Vector3();
  let t = 0;
  let look = 0;

  const keep = () => writeSave(saves, { grimoire: g, duels });
  const view = () => ({ ...g, carried: carried(g), book: book(g), club: { ...duels.club }, players: { ...duels.players }, title: titleOf(unlocked) });
  const told = () => tell('grimoire', view());

  function find(id) {
    const spell = foundById(id);
    const r = findRule(g.found, id);
    if (!spell || !r.fresh) return false;
    g = { ...g, found: r.found };
    keep();
    sounds.found();
    wand?.tint?.(spell.colour, TINT);
    tell('line', { name: `${spell.word} · in your spellbook`, text: spell.page });
    tell('found', { id });
    for (const a of firstFinds(g.found)) tell('achievement', { id: a });
    told();
    return true;
  }

  const clear = () => {
    for (const s of shown) s.mesh.removeFromParent();
    shown = [];
  };

  // a room just gone into: its pages hung, its `use` taught to read them
  function dress(r, id) {
    clear();
    if (!r || !id) return;
    const here = spotsIn(id, g.found);
    if (!here.length) return;
    r.spots = r.spots ?? [];
    const own = r.use?.bind(r) ?? null;
    r.use = (spot) => {
      if (!String(spot).startsWith('page:')) return own?.(spot);
      const sid = String(spot).slice(5);
      r.spots = r.spots.filter((p) => p.id !== spot);
      shown.find((x) => x.id === sid)?.mesh.removeFromParent();
      shown = shown.filter((x) => x.id !== sid);
      find(sid);
      return true;
    };
    for (const s of here) {
      const at = spotFor(s, r);
      r.spots.push({ id: `page:${s.id}`, at: at.at, r: at.r, verb: 'Read', label: LABEL });
      const mesh = new THREE.Mesh(pageGeometry(s), pageMaterial(s));
      mesh.name = `page:${s.id}`;
      mesh.position.set(at.at[0], (r.floorAt?.(at.at[0], at.at[1]) ?? 0) + LIFT, at.at[1]);
      r.group?.add(mesh);
      shown.push({ id: s.id, mesh, y: mesh.position.y, glow: new THREE.Color(s.colour).multiplyScalar(2) });
    }
  }

  return {
    hear(type, data = {}) {
      const e = data && typeof data === 'object' ? data : {};
      if (type === 'room') dress(room(), e.id ?? null);
      else if (type === 'restricted') for (const id of finds({ room: 'library', hour: hours() % 24, event: { type, ...e } })) find(id);
      else if (type === 'club') {
        duels = { ...duels, club: { ...duels.club, [e.won ? 'won' : 'lost']: duels.club[e.won ? 'won' : 'lost'] + 1 } };
        keep();
        if (e.won && e.dark) tell('achievement', { id: 'hp-club-dark' });
        told();
      }
    },
    step(dt) {
      t += dt;
      duelists?.step(dt);
      // (the pages turning slowly, and rising and falling a little, so they catch the eye)
      const pool = cards();
      for (const [i, s] of shown.entries()) {
        s.mesh.rotation.y = t * 0.8 + i;
        s.mesh.rotation.z = Math.sin(t * 1.3 + i) * 0.15;
        s.mesh.position.y = s.y + Math.sin(t * 1.4 + i) * 0.06;
        // (a mote of its colour now and then, drifting up off it: seen across the room)
        if (pool && s.mesh.parent && Math.random() < dt * 5) {
          s.mesh.getWorldPosition(mote);
          pool.spawn({ p: [mote.x + (Math.random() - 0.5) * 0.2, mote.y - 0.1, mote.z + (Math.random() - 0.5) * 0.2], v: [0, 0.25, 0], life: 1.4, size: 0.05, colour: s.glow, grow: 0.4, drag: 0.5 });
        }
      }
      if ((look -= dt) > 0) return;
      look = LOOK_EVERY;
      const w = where();
      if (w.room) return;
      const place = placeAt(w.x ?? 0, w.z ?? 0);
      if (!place) return;
      for (const id of finds({ place: place.id, hour: hours() % 24, lit: Boolean(w.lit) })) find(id);
    },
    view,
    carried: () => carried(g),
    night: () => isNight(hours() % 24),
    carry(ids) {
      g = carryRule(g, ids);
      keep();
      told();
      return view();
    },
    // the wand’s light and finish: only what an achievement has opened
    dress(pick = {}, list = unlocked) {
      unlocked = Array.isArray(list) ? list : [];
      const ok = (id) => (id && isOpen(id, unlocked) ? id : null);
      const next = { ...g, light: 'light' in pick ? ok(pick.light) : ok(g.light), finish: 'finish' in pick ? ok(pick.finish) : ok(g.finish) };
      if (next.light !== g.light || next.finish !== g.finish) {
        // (only what was picked is written: a choice isn’t lost while the achievements are still loading)
        if ('light' in pick || 'finish' in pick) {
          g = next;
          keep();
          told();
        }
      }
      wand?.dress?.({ light: lightOf(next.light), finish: finishOf(next.finish) });
      return view();
    },
    find,
    // what the duel pack needs from the world: what you carry, whether it’s night here, your title
    kit: () => ({ k: carried(g), night: isNight(hours() % 24), title: titleOf(unlocked), house: house() }),
    duel: (get) => duelists?.link(get),
    // a duel against another student over: kept, and what it earned told
    duelled(result) {
      if (!result || seenDuels.has(result.n)) return false;
      seenDuels.add(result.n);
      const r = afterDuel(duels.players, result);
      duels = { ...duels, players: r.record };
      keep();
      for (const id of r.earned) tell('achievement', { id });
      told();
      return true;
    },
    duelists,
    dispose() {
      duelists?.dispose();
      clear();
      disposePages();
      sounds.dispose();
    },
  };
}
