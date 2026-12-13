// The duelling club (quest 8, rules/duel.js): the stage down the middle of
// the Defence classroom, Malfoy at the far end of it. Three rounds on the
// wand’s own keys: 6 Expelliarmus, 7 Stupefy, 8 Protego. His wand lights
// before every spell he lets go; Protego as his bolt arrives (its first
// part) sends it straight back. An Expelliarmus that lands takes the round;
// a Stupefy that lands puts the one it hits on the floor and loses them it.
// First to two rounds, twenty points; lose, and E has you up again. He
// remembers earlier visits' duels (rules/remember.js) and says so.
// The spells you’ve found and carry (play/grimoire.js, the spellbook’s
// three) are on 1, 2 and 3 while it runs, with what rules/arts.js says
// they do and cost: a price in points is taken, a backfire loses you the
// round, and how it came out goes to the spellbook’s record ('club').
//
//   create(ctx, at) → { step, act(down), state(), over, dispose() }

import * as THREE from 'three';
import { CASTS, DUEL, FOE_LINES, duelBot, newDuel, result, stepDuel } from '../../rules/duel';
import { MALFOY, duelLine, duelNote } from '../../rules/remember';
import { spellById } from '../../rules/spells';
import { createBolt } from '../glow';
import { makeProp } from '../props';
import { createSpellSounds } from '../spellSounds';
import { createArtsLook } from '../artsLook';
import { artOf, modsOf } from '../../rules/arts';
import { createVeil, frame, furniture } from './kit';

const WHO = 'Malfoy';
const CHEST = 1.25; // m: where the bolts fly, over the floor
const NAMES = { you: 'You', foe: 'Malfoy' };
// the wheel’s spells whose keys (1, 2, 3) cast what you carry while the duel runs
const KEYED = ['lumos', 'leviosa', 'alohomora'];
// a line of his by its words, so the cast can answer for it (rules/remember.js)
const KEY_OF = Object.fromEntries(Object.entries(FOE_LINES).map(([k, text]) => [text, k]));

export function create(ctx, at) {
  const { scene, camera, house, rt, floorAt, said, cards, wand, feel } = ctx;
  const f = frame(at, floorAt);
  const group = new THREE.Group();
  group.name = 'hogwarts-lesson-duel';
  scene.add(group);
  const sounds = createSpellSounds(rt);
  const veil = createVeil(scene);

  // the stage between you, Malfoy at its far end facing you
  const stage = furniture('platform', { house, w: 1.3, d: DUEL.gap - 1.6, h: 0.5 });
  stage.position.copy(f.put(0, DUEL.gap / 2));
  stage.rotation.y = f.yaw;
  // (in the Defence classroom the platform is the room’s own)
  if (!ctx.room) group.add(stage);
  const foeAt = f.put(0, DUEL.gap);
  const foe = ctx.figure?.('malfoy', { height: 1.45 }) ?? null;
  const stand = foe ? null : makeProp('student', { house, rt, tint: '#1a472a' });
  const body = foe?.group ?? stand;
  body.position.copy(foeAt);
  body.rotation.order = 'YXZ'; // (so he falls back, whichever way he faces)
  body.rotation.y = f.yaw;
  group.add(body);
  const foeTip = () =>
    foeAt
      .clone()
      .add(new THREE.Vector3(0, 0.95, 0))
      .add(new THREE.Vector3(Math.sin(f.yaw) * 0.45, 0, Math.cos(f.yaw) * 0.45));
  const head = foeAt.clone().setY(foeAt.y + 2.4); // (his bubble over his head, not on it)
  // his wand, for when it’s knocked out of his hand
  const foeWand = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.3, 5).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#3a2a1f' }));
  foeWand.visible = false;
  group.add(foeWand);

  const along = (x) => f.put(0, x, CHEST); // a point on the duel’s line, x from you
  const look = createArtsLook(cards);
  const carry = ctx.grimoire?.carried?.() ?? [];
  const fresh = () => newDuel({ seed: Math.floor(Math.random() * 1e6), carry, night: ctx.grimoire?.night?.() ?? false, mods: { you: modsOf(ctx.houseName) } });
  let d = fresh();
  let pending = null; // a cast key pressed, for the next step
  let t = 0;
  let left = -1;
  let down = { you: 0, foe: 0 }; // s on the floor
  let flung = null; // { from, v, t }: a wand in the air
  const views = []; // a drawn bolt for each of the rules’ bolts
  const heard = []; // his lines this time, for the checks (state().said)
  const say = (text) => text && heard.push(text) && said?.say(WHO, text, head);
  // Malfoy remembers earlier visits' duels (the living cast: ctx.cast, lib/npc/world.js),
  // each callback once a visit, however many rematches
  const memory = {};
  const line = (text) => (KEY_OF[text] ? duelLine(KEY_OF[text], ctx.cast?.recall(MALFOY) ?? {}, memory) : text);
  // a fresh duel's opening line is in its own events, which the first step clears
  // before they're read: said here, as each duel begins
  const opening = () => {
    for (const e of d.ev) if (e.type === 'line') say(line(e.text));
  };
  opening();
  const objective = () => {
    if (d.over) ctx.objective(d.winner === 'you' ? null : 'E · ask him for another', true);
    else ctx.objective(`Round ${d.round} · you ${d.wins.you}, Malfoy ${d.wins.foe} · 6 Expelliarmus · 7 Stupefy · 8 Protego${carry.map((id, i) => ` · ${i + 1} ${spellById(id).word}`).join('')}`);
  };
  // the wand’s keys are the duel’s while it runs (its other spells are its own)
  wand?.setDuel?.(true);
  wand?.take?.((id) => {
    if (d.over) return false;
    const found = carry[KEYED.indexOf(id)];
    if (found) {
      pending = found;
      return found;
    }
    if (!CASTS.includes(id)) return false;
    pending = id;
    return true;
  });
  objective();
  // (the spells you carry, for the touch buttons the HUD shows while this runs)
  ctx.tell?.('duelkeys', { spells: carry });

  const self = {
    over: false,
    act(isDown) {
      if (!isDown) return true;
      if (d.over && d.winner !== 'you') {
        d = fresh();
        opening();
        objective();
      }
      return true;
    },
    step(dt) {
      t += dt;
      const input = pending ? { cast: pending } : {};
      pending = null;
      d = stepDuel(d, input, dt);
      for (const e of d.ev) {
        if (e.type === 'line') say(line(e.text));
        else if (e.type === 'cast' && e.who === 'foe') {
          if (e.spell === 'protego') sounds.hum();
          else sounds.cast(spellById(e.spell));
        } else if (e.type === 'cast' && artOf(e.spell)?.duel?.kind === 'self') look.burst(e.spell, wand?.tip?.() ?? along(0.4));
        else if (e.type === 'price') ctx.points(-e.points, 'dark');
        else if (e.type === 'fizzle') {
          sounds.fizzle();
          ctx.toast?.('Only a grey puff: that one is for after dark.');
        } else if (e.type === 'backfire') {
          sounds.hit('hit');
          feel?.trauma?.(0.8);
          ctx.toast?.('It went off in your hand.');
        } else if (e.type === 'broken') sounds.hit('hit');
        else if (e.type === 'bound' || e.type === 'hushed') {
          sounds.hit('blocked');
          if (e.on === 'you') ctx.toast?.(e.type === 'bound' ? 'Bound: nothing will come out of your wand.' : 'Hushed: your bolts have gone cold.');
        } else if (e.type === 'back' || e.type === 'blocked') sounds.hit(e.type === 'back' ? 'back' : 'blocked');
        else if (e.type === 'hit') {
          sounds.hit('hit');
          const p = e.on === 'you' ? along(0.6) : along(DUEL.gap - 0.4);
          if (cards)
            for (let i = 0; i < 26; i++)
              cards.spawn({ p: p.toArray(), v: [(Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4], life: 0.5, size: 0.08, colour: new THREE.Color(spellById(e.spell).colour).multiplyScalar(2.4), drag: 3 });
          if (e.on === 'you') feel?.trauma?.(0.6);
        } else if (e.type === 'knockdown') down[e.on] = e.for ?? DUEL.between;
        else if (e.type === 'disarmed' && e.on === 'foe') flung = { from: foeTip(), v: new THREE.Vector3(Math.sin(f.yaw) * -2 + (Math.random() - 0.5) * 2, 4.5, Math.cos(f.yaw) * -2), t: 0 };
        else if (e.type === 'disarmed' && e.on === 'you') wand?.visible?.(false);
        else if (e.type === 'round') {
          wand?.visible?.(true);
          objective();
        } else if (e.type === 'roundOver') objective();
        else if (e.type === 'over') {
          const r = result(d);
          ctx.tell?.('club', { won: r.won, dark: Boolean(r.dark) });
          ctx.cast?.note(MALFOY, { authored: true }, duelNote(r));
          if (r.won) {
            ctx.points(r.points, 'duel');
            ctx.done({ won: true });
            left = 5;
          }
          objective();
        }
      }
      // the bolts on the line, each its own colour, a trail behind it
      while (views.length < d.bolts.length) {
        const v = createBolt('#ffffff');
        group.add(v.group);
        views.push({ v, spell: null });
      }
      while (views.length > d.bolts.length) {
        const g = views.pop();
        group.remove(g.v.group);
        g.v.dispose();
      }
      d.bolts.forEach((b, i) => {
        if (views[i].spell !== b.spell) {
          group.remove(views[i].v.group);
          views[i].v.dispose();
          views[i] = { v: createBolt(spellById(b.spell).colour), spell: b.spell };
          group.add(views[i].v.group);
        }
        const p = along(b.x);
        views[i].v.group.position.copy(p);
        views[i].v.group.lookAt(along(b.x + b.dir));
        // (a found spell trails its own look; Nocticula’s own light only shows for its last two metres)
        const ahead = along(b.x + b.dir).sub(p).normalize();
        if (artOf(b.spell)?.duel?.unseen) views[i].v.set(b.dir === -1 && b.x < 2.5 ? 1 : 0.06);
        if (look.trail(b.spell, p, ahead, t)) return;
        if (cards && Math.random() < 0.8) cards.spawn({ p: p.toArray(), v: [0, 0, 0], life: 0.3, size: 0.09, colour: new THREE.Color(spellById(b.spell).colour).multiplyScalar(2.2), grow: -0.5, drag: 0 });
      });
      // his wind-up: his wand tip lights in the colour of what’s coming
      if (d.foe.windup && cards) cards.spawn({ p: foeTip().toArray(), v: [0, 0, 0], life: 0.06, size: 0.18 + Math.sin(t * 30) * 0.04, colour: new THREE.Color(spellById(d.foe.windup.spell).colour).multiplyScalar(3), drag: 0 });
      // his shield, a dome round him while it’s up
      const sh = d.foe.shield != null && d.t - d.foe.shield < 1;
      if (sh && cards && Math.random() < 0.9) {
        const a = Math.random() * Math.PI * 2;
        const b = Math.random() * Math.PI * 0.5;
        cards.spawn({
          p: [foeAt.x + Math.cos(a) * Math.cos(b) * 1.1, foeAt.y + 0.9 + Math.sin(b) * 1.1, foeAt.z + Math.sin(a) * Math.cos(b) * 1.1],
          v: [0, 0, 0],
          life: 0.25,
          size: 0.1,
          colour: new THREE.Color('#cfe6ff').multiplyScalar(1.6),
          drag: 0,
        });
      }
      // your ward, if one’s up: Contraria’s ring, Murus’s wall, ahead of you down the line
      for (const id of ['contraria', 'murus']) {
        const from = id === 'contraria' ? d.you.ward : d.you.wall;
        if (from != null && d.t >= from && d.t < from + 2) look.ward(id, f.put(0, 0.2), along(1).sub(along(0)).normalize(), 1 - (d.t - from) / 2);
      }
      // on the floor (Stupefy), and up again
      for (const who of ['you', 'foe']) down[who] = Math.max(0, down[who] - dt);
      const lie = Math.min(1, down.foe * 3) * (down.foe > 0 ? 1 : 0);
      body.rotation.set(-lie * 1.45, f.yaw, 0);
      veil.set(down.you > 0 ? Math.min(0.7, down.you) : 0);
      veil.update(camera);
      if (flung) {
        flung.t += dt;
        const p = flung.from.clone().addScaledVector(flung.v, flung.t);
        p.y -= 4.9 * flung.t * flung.t;
        foeWand.visible = p.y > floorAt(p.x, p.z);
        foeWand.position.copy(p);
        foeWand.rotation.x += dt * 14;
        if (!foeWand.visible) flung = null;
      }
      if (left > 0 && (left -= dt) <= 0) self.over = true;
      return true;
    },
    // the bot’s hands: the beat for Protego, and its spell when it may
    bot() {
      const r = duelBot(d);
      if (r.cast) pending = r.cast;
      if (d.over && d.winner !== 'you') self.act(true);
    },
    state: () => ({ round: d.round, wins: { ...d.wins }, over: d.over, winner: d.winner, bolts: d.bolts.length, windup: d.foe.windup?.spell ?? null, names: NAMES, said: [...heard] }),
    dispose() {
      ctx.tell?.('duelkeys', { spells: null });
      wand?.take?.(null);
      wand?.setDuel?.(false);
      wand?.visible?.(true);
      veil.dispose();
      for (const g of views) g.v.dispose();
      scene.remove(group);
      foe?.dispose?.();
      stand?.traverse((o) => o.geometry?.dispose?.());
      stage.geometry.dispose();
      foeWand.geometry.dispose();
    },
  };
  return self;
}
