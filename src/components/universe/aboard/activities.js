// The things you work aboard a walked ship (the walk is ./falconWalk.js), each a game of its own rules
// (lib/aboard/) drawn by its own props, hung in the ship's build before its programs are made: in the Falcon's hold
// the dejarik table, played against Chewie (dejarik.js, ./dejarikHolo.js), and the engineering station, three
// alignments that recharge the shields and mend some of the hull's wear on the live ship (diagnostics.js,
// ./falconConsole.js); in the RV the galley bench's pressure pot (galley.js, ./rvBench.js) and the radio scanner on
// the cab's dash, run through the places nearest the ship on the map (radio.js, ./rvRadio.js).
//
// E at one opens it: the walk stops, the camera eases over it (shot()), and the keys work it: A and D (or the arrows,
// or a tablet's left thumb across) choose or turn, E does, S (the thumb back) steps away; Esc does too. What the crew
// say is a caption (./activityLines.js) on the line under the picture; what it does sounds (./activitySounds.js). At
// rest each still lives: the board's creatures stand faint, the station reads the ship, the radio shows the nearest.
//
//   THINGS: { [kind]: [useId, …] } the uses that open a thing
//   createActivities({ kind, ship, beacons, distance, say }) → acts
//     ship: { read() → { shield 0…100, wear 0…1 }, mend({ shield, wear }) }: the live ship (scene.js)
//     beacons() → { ship: { x, y, z, heading }, places: [{ id, name, at }] }; distance(units) → words
//     say(text): a caption, for the walk's note
//     attach(root) → its props hung in the build (once); can(useId) → whether E there opens a thing
//     open(useId, walker) → whether it opened; active() → the open thing's use id, or null
//     frame(dt, clock, input): every frame aboard (input: the walk's move, strafe, turn)
//     press() → E, in an open thing; close() → whether one was open (Esc, S)
//     shot() → { pos, look } over the open thing, or null; prompt() → E's words in it, or null
//     fresh(): a new walk (the hull's mend may be had once a walk); dispose()
import * as THREE from 'three';
import { crewMove, legalMoves, movesOf, newGame, play, reset, CREATURES } from '../../../lib/aboard/dejarik';
import { inBand, lights, lock, needle, newDiagnostic, tick as tickDiag, turn as turnDiag, STEPS } from '../../../lib/aboard/diagnostics';
import { hobOf, newGalley, pressGalley, steamOf, stepGalley } from '../../../lib/aboard/galley';
import { beaconsFrom, tune } from '../../../lib/aboard/radio';
import { createLines } from './activityLines';
import { cue } from './activitySounds';
import { BOARD, cellAt, createDejarikHolo } from './dejarikHolo';
import { createFalconConsole, SCREEN, toShip } from './falconConsole';
import { createRvBench } from './rvBench';
import { createRvRadio } from './rvRadio';

export const THINGS = Object.freeze({ falcon: Object.freeze(['table', 'station']), rv: Object.freeze(['galley', 'radio']) });
const THINK = 0.9; // seconds Chewie takes over his move
const EDGE = 0.5; // how far a key or a thumb goes before it is a step

const v3 = (v) => [v.x, v.y, v.z];

export function createActivities({ kind, ship = null, beacons = null, distance = (u) => `${Math.round(u)}`, say = () => {} } = {}) {
  const line = createLines();
  const speak = (thing, what) => {
    const l = line(thing, what);
    if (l) say(l);
  };
  let open = null; // the use id
  let walkerAt = null;
  let seed = 1;
  let mended = false;
  let edges = { h: 0, v: 0 };
  const things = {};

  // ── the dejarik table ──
  if (kind === 'falcon') {
    const holo = createDejarikHolo();
    let game = newGame(seed);
    let phase = 'rest'; // rest | pick | aim | wait | over
    let options = [];
    let at = 0;
    let picked = null;
    let wait = 0;
    let lit = 0;
    // (the cells in the order they stand across the picture, left to right, as A and D go)
    const across = (cells) => {
      const s = shotOf();
      const right = new THREE.Vector3().subVectors(new THREE.Vector3(...s.look), new THREE.Vector3(...s.pos)).cross(new THREE.Vector3(0, 1, 0)).normalize();
      return [...cells].sort((a, b) => cellAt(a).dot(right) - cellAt(b).dot(right));
    };
    const shotOf = () => {
      const c = new THREE.Vector3(...BOARD.at);
      const d = walkerAt ? new THREE.Vector3(walkerAt.x - c.x, 0, walkerAt.z - c.z) : new THREE.Vector3(-0.6, 0, -0.5);
      if (d.lengthSq() < 1e-4) d.set(-0.6, 0, -0.5);
      d.normalize();
      return { pos: v3(c.clone().addScaledVector(d, 0.7).add(new THREE.Vector3(0, 0.66, 0))), look: v3(c.clone().add(new THREE.Vector3(0, 0.02, 0))) };
    };
    const mine = () => game.pieces.filter((p) => p.side === 'you' && movesOf(game, p.id).length);
    const toPick = () => {
      phase = 'pick';
      picked = null;
      const cells = across(mine().map((p) => p.at));
      options = cells.map((cell) => game.pieces.find((p) => p.at === cell).id);
      at = Math.min(at, Math.max(0, options.length - 1));
    };
    const toAim = (id) => {
      phase = 'aim';
      picked = id;
      const moves = movesOf(game, id);
      options = across(moves.map((m) => m.to)).map((to) => moves.find((m) => m.to === to));
      at = 0;
    };
    const marks = () => {
      if (phase === 'pick') return { cursor: game.pieces.find((p) => p.id === options[at])?.at ?? null };
      if (phase === 'aim') {
        const moves = movesOf(game, picked);
        return { picked: game.pieces.find((p) => p.id === picked)?.at, cursor: options[at]?.to, targets: moves.filter((m) => !m.take).map((m) => m.to), takes: moves.filter((m) => m.take).map((m) => m.to) };
      }
      return game.last ? { targets: [game.last.from], cursor: null, picked: game.last.to } : {};
    };
    const after = (events, by) => {
      if (events.includes('take')) (cue('take'), speak('table', by === 'you' ? 'take' : 'taken'));
      else cue('holo');
      if (events.includes('won')) (cue('chime'), speak('table', 'won'));
      if (events.includes('lost')) speak('table', 'lost');
      if (events.includes('even')) speak('table', 'even');
    };
    things.table = {
      root: holo.root,
      shot: shotOf,
      open() {
        if (game.over) game = reset(game);
        cue('holo');
        speak('table', 'open');
        at = 0;
        if (game.turn === 'you') toPick();
        else (phase = 'wait'), (wait = THINK);
        holo.set(game, marks());
      },
      step(dir) {
        if ((phase === 'pick' || phase === 'aim') && options.length) {
          at = (at + dir + options.length) % options.length;
          cue('click');
          holo.set(game, marks());
        }
      },
      back() {
        if (phase !== 'aim') return false;
        toPick();
        holo.set(game, marks());
        return true;
      },
      press() {
        if (phase === 'over') {
          game = reset(game);
          speak('table', 'again');
          cue('holo');
          toPick();
        } else if (phase === 'pick' && options.length) toAim(options[at]);
        else if (phase === 'aim' && options[at]) {
          const r = play(game, picked, options[at].to);
          if (r) {
            game = r.state;
            after(r.events, 'you');
            if (game.over) phase = 'over';
            else (phase = 'wait'), (wait = THINK);
          }
        }
        holo.set(game, marks());
      },
      close() {
        phase = 'rest';
        holo.set(game, {});
      },
      frame(dt, clock, on) {
        if (phase === 'wait' && on) {
          wait -= dt;
          if (wait <= 0) {
            const m = crewMove(game);
            const r = m ? play(game, m.piece, m.to) : null;
            if (r) {
              game = r.state;
              after(r.events, 'them');
            }
            if (game.over) phase = 'over';
            else if (!legalMoves(game, 'you').length) phase = 'over';
            else toPick();
            holo.set(game, marks());
          }
        }
        lit += ((on ? 1 : 0) - lit) * Math.min(1, dt * 4);
        holo.frame(dt, clock, lit);
      },
      prompt() {
        if (phase === 'pick') {
          const p = game.pieces.find((q) => q.id === options[at]);
          return p ? `Pick up the ${CREATURES[p.kind].name} · A D another · S stand up` : null;
        }
        if (phase === 'aim') {
          const m = options[at];
          const victim = m?.take && game.pieces.find((q) => q.id === m.take);
          return victim ? `Take the ${CREATURES[victim.kind].name} · A D another · S put it back` : 'Move it here · A D another cell · S put it back';
        }
        if (phase === 'over') return `${game.over === 'you' ? 'You won' : game.over === 'them' ? 'Chewie won' : 'A draw'} · play again · S stand up`;
        return null;
      },
      dispose: () => holo.dispose(),
    };
    holo.set(game, {});
  }

  // ── the engineering station ──
  if (kind === 'falcon') {
    const panel = createFalconConsole();
    let diag = null;
    let clockNow = 0;
    const live = () => ship?.read?.() ?? { shield: 100, wear: 0 };
    const screenAt = () => toShip(...SCREEN.at);
    things.station = {
      root: panel.root,
      shot() {
        const s = screenAt();
        const n = toShip(SCREEN.at[0], SCREEN.at[1], SCREEN.at[2] + 1).sub(s);
        return { pos: v3(s.clone().addScaledVector(n, 0.88).add(new THREE.Vector3(0, 0.08, 0))), look: v3(s) };
      },
      open() {
        const now = live();
        diag = newDiagnostic({ shield: now.shield, wear: now.wear, seed: ++seed });
        cue('relay');
        speak('station', 'open');
      },
      step() {},
      back: () => false,
      press() {
        if (!diag || diag.done) {
          things.station.open();
          return;
        }
        const r = lock(diag);
        diag = r.state;
        if (r.event === 'locked') (cue('relay'), speak('station', 'locked'));
        if (r.event === 'fault') (cue('fault'), speak('station', 'fault'));
        if (r.event === 'done') {
          cue('relay');
          cue('chime');
          // (the shields to full; the hull's wear mended once a walk)
          ship?.mend?.({ shield: r.repair.shield, wear: mended ? 0 : r.repair.wear });
          mended = true;
          speak('station', 'done');
        }
      },
      close() {
        diag = diag?.done ? diag : null;
      },
      turn(h, dt) {
        if (diag && !diag.done) diag = turnDiag(diag, h, dt);
      },
      frame(dt, clock, on) {
        clockNow = clock;
        if (diag) diag = tickDiag(diag, dt);
        const now = live();
        panel.show({ diag: on ? diag : diag?.done ? diag : null, needle: diag ? needle(diag) : 0, shield: now.shield, wear: now.wear, active: on, done: Boolean(diag?.done) });
        panel.frame(dt, clockNow, diag && (on || diag.done) ? lights(diag) : null);
      },
      prompt() {
        if (!diag || diag.done) return 'Run the cycle again · S step back';
        const name = STEPS[diag.step].name.toLowerCase();
        return `${inBand(diag) ? 'Lock' : 'Turn to the band:'} the ${name} · A D turn · S step back`;
      },
      dispose: () => panel.dispose(),
    };
  }

  // ── the galley bench ──
  if (kind === 'rv') {
    const bench = createRvBench();
    let pot = newGalley();
    things.galley = {
      root: bench.root,
      settle: (b) => bench.settle(b),
      shot() {
        const p = bench.at();
        return { pos: v3(p.clone().add(new THREE.Vector3(-0.64, 0.5, -0.16))), look: v3(p.clone().add(new THREE.Vector3(0, 0.06, 0))) };
      },
      open() {
        cue('click');
      },
      step() {},
      back: () => false,
      press() {
        const r = pressGalley(pot);
        pot = r.state;
        if (r.event === 'lit') (cue('click'), speak('galley', 'lit'));
        if (r.event === 'early') speak('galley', 'early');
        if (r.event === 'done') (cue('hiss'), cue('chime'), speak('galley', 'done'));
        if (r.event === 'late') (cue('hiss'), speak('galley', 'late'));
      },
      close() {},
      frame(dt, clock) {
        const r = stepGalley(pot, dt);
        pot = r.state;
        if (r.events.includes('ready')) (cue('chime'), speak('galley', 'ready'));
        if (r.events.includes('blown')) (cue('hiss'), speak('galley', 'blown'));
        bench.frame(dt, clock, pot, steamOf(pot), hobOf(pot));
      },
      prompt() {
        if (pot.phase === 'cold') return 'Light the burner · S step back';
        if (pot.phase === 'heating') return 'Let it off in the green · S step back';
        return null;
      },
      dispose: () => bench.dispose(),
    };
  }

  // ── the radio scanner ──
  if (kind === 'rv') {
    const set = createRvRadio();
    let list = [];
    let at = 0;
    let since = Infinity;
    const read = () => {
      list = beaconsFrom(beacons?.() ?? {});
      at = Math.min(at, Math.max(0, list.length - 1));
    };
    const words = (b) => (b ? `${b.name} · ${b.freq.toFixed(3)} MHz · bearing ${String(Math.round(b.bearing) % 360).padStart(3, '0')}°` : null);
    things.radio = {
      root: set.root,
      settle: (b) => set.settle(b),
      shot() {
        const r = set.at();
        return { pos: v3(r.clone().add(new THREE.Vector3(-0.04, 0.26, 0.46))), look: v3(r) };
      },
      open() {
        read();
        at = 0;
        cue('static');
        cue('ping');
        if (list.length) speak('radio', 'open');
        else speak('radio', 'none');
      },
      step(dir) {
        if (!list.length) return;
        at = tune(at, list.length, dir);
        cue('static');
        cue('ping');
        say(words(list[at]));
      },
      back: () => false,
      press() {
        things.radio.step(1);
      },
      close() {},
      frame(dt, clock, on) {
        since += dt;
        if (since > 1) {
          since = 0;
          read();
        }
        const b = list[on ? at : 0] ?? null;
        set.show({ beacon: b, index: at, count: list.length, range: b ? distance(b.dist) : '', active: on });
      },
      prompt: () => (list.length ? 'Next channel · A D tune · S step back' : 'Scan again · S step back'),
      dispose: () => set.dispose(),
    };
  }

  const thing = () => (open ? things[open] : null);
  const self = {
    attach(root) {
      for (const t of Object.values(things)) {
        if (t.root.parent !== root) root.add(t.root);
        t.settle?.(root);
        // (what is only light throws no shadow: the walk's picture reads lightOnly after it sets every mesh casting)
        t.root.traverse((o) => {
          if (o.isPoints || o.material?.isMeshBasicMaterial) {
            o.userData.lightOnly = true;
            o.castShadow = false;
          }
        });
      }
    },
    can: (id) => Boolean(things[id]),
    open(id, walker = null) {
      if (!things[id]) return false;
      if (open && open !== id) self.close();
      open = id;
      walkerAt = walker ? { x: walker.x, z: walker.z } : null;
      edges = { h: 0, v: 0 };
      things[id].open();
      return true;
    },
    active: () => open,
    frame(dt, clock, input = {}) {
      const t = thing();
      if (t) {
        const h = Math.max(-1, Math.min(1, (input.strafe ?? 0) + (input.turn ?? 0)));
        const v = Math.max(-1, Math.min(1, input.move ?? 0));
        const hs = Math.abs(h) > EDGE ? Math.sign(h) : 0;
        const vs = Math.abs(v) > EDGE ? Math.sign(v) : 0;
        if (hs && hs !== edges.h) t.step(hs);
        if (vs < 0 && edges.v >= 0 && !t.back()) self.close();
        edges = { h: hs, v: vs };
        t.turn?.(h, dt);
      }
      for (const [id, x] of Object.entries(things)) x.frame(dt, clock, id === open);
    },
    press() {
      const t = thing();
      if (!t) return false;
      t.press();
      return true;
    },
    close() {
      const t = thing();
      if (!t) return false;
      t.close();
      open = null;
      return true;
    },
    shot: () => thing()?.shot() ?? null,
    prompt: () => thing()?.prompt() ?? null,
    fresh() {
      mended = false;
    },
    dispose() {
      for (const t of Object.values(things)) t.dispose();
    },
  };
  return self;
}
