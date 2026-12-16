// What every destination's builder (./<id>.js) starts from: the room kit
// (../interiors/shell.js's makeRoom) with the place's box from
// ./destinations.js, and
//   - outdoors, a sky (../sky.js) and a painted ground running out past the box;
//   - indoors, a floor, a ceiling and four walls round the box;
//   - the portal home, swirling where the place's way back is;
//   - its people and things from the Meshy cast, fetched once the place is
//     up (so the portal's swirl never waits on them) and left out if one
//     won't load: never a person in shapes (the plan's rule).
//
// stage(kit, id, opts) → { R, d, A, cx, cz, P(dx, dz) (a spot in the world
// from the place's middle), figure(kind, at), people(), done(light, update),
// hunt(on), calm(), power({ glow }), freeze({ splash }), sequence({ lamps }), climb({ stairs }),
// taken(), picked(), grant(game, done, state) } (and the NPC behaviour below: anyone
// placed with `ai`; and a place run on power, below; whichever game a place
// runs, its `meter` action is the HUD's readout of it: ../games/meter.js;
// and each runs again once won, every win a run kept by ./records.js)

import * as THREE from 'three';
import { dressDistricts, districtPieces } from './districtScene';
import { STREET_SKY, makeSky } from '../sky';
import { BOX, ceilings, makeRoom, tiledPaint, wallLine } from '../interiors/shell';
import { at, speckle } from '../kit';
import { RIGGED } from '../../portal/meshyCast';
import { destinationById } from './destinations';
import { nameOf } from './names';
import { createNpcs } from '../npc';
import { hardIn } from '../rules';
import { attend } from '../living';
import { TUNING as POWER, newPower, powerNews, powerReadout, stepPower } from '../games/power';
import { curse, dealNews, dealReadout, newDeal, stepDeal } from '../games/deal';
import { seeded } from '../../../../lib/seeded';
import { freezeEyes, freezeNews, freezeReadout, jumpSplashes, moving, newFreeze, stepFreeze } from '../games/freeze';
import { findNews, findReadout, newFind, pickDecoys, pickOurs, stepFind } from '../games/find';
import { TUNING as SEQUENCE, hidden, litSets, memoryLength, memoryOrder, newSequence, runningOrder, sequenceNews, sequenceReadout, showing, stepSequence } from '../games/sequence';
import { climbNews, climbReadout, moods, newClimb, poseTime, stairPose, stepClimb } from '../games/climb';
import { cheerTask, newCheer, stepCheer } from '../games/cheer';
import { holdNews, holdReadout, newHold, released, stepHold } from '../games/hold';
import { TRIS, WORLDS } from './worlds';
import { REPLAY, endRun, newRun, parOf, rearms, recordLine, tallyRun, writeBest } from './records';
import { CLOCK_SHARE, RELEASE_PACE, dayKey, riftOf, riftWonLine, winRift } from './rift';
import { BLOCKS } from './blocks';
import { outskirtsOf } from './outskirts';
import { groundSize, roomFog, surround, wallOpenings, watchOf } from './surround';
import { createFigureClock } from './figureClock';

// a speckled paint for a floor or the ground
export const specks = (base, specks, seed = 7, n = 1600, size = 2) => (g, w, h) => speckle(g, w, h, { base, specks, n, size, seed });

export function stage(kit, id, { ground, groundTile = 4, floor, floorTile = 2, wall = 0xd8d0c0, wallH = null, ceiling = 0xe9e0cc, skirt = 0x5e4734, dado = null } = {}) {
  const d = destinationById(id);
  const A = d.settlement ?? d.area;
  const R = makeRoom(kit, id);
  const { x: cx, z: cz } = d.centre;
  const P = (dx, dz) => [cx + dx, cz + dz];
  const plantings = [], scenery = [];
  const setPiece = (model, dx, dz, h, turn = 0, y = 0) => {
    scenery.push({ model, x: cx + dx, z: cz + dz, h, turn, y, piece: true });
  };
  // Foreground plants share the world's instanced kit models and its loading lifecycle.
  const plant = (node, dx, dz, h, turn = 0, y = 0) => {
    plantings.push({ model: `q:${node}`, x: cx + dx, z: cz + dz, h, turn, y, s: 1, planted: true });
  };
  let sky = null;
  // the world round it (./worlds.js): what stands round it, who's about
  const world = WORLDS[id] ?? null;
  let groundOut = null; // (with a world, the ground's laid once its reach is known: at done())

  if (d.kind === 'outdoor') {
    sky = makeSky(560, d.sky, id);
    R.group.add(sky.dome);
    R.noInk.push(sky.dome);
    // the ground, out well past the box to the horizon's fog (and past the fog, with a world round it)
    const mat = tiledPaint(kit.mats, `c137-${id}-ground`, 256, groundTile, ground ?? specks('#7a9a52', ['#6a8a46', '#8aaa5e']), { color: 0xffffff });
    groundOut = (reach) => {
      const [gw, gd] = groundSize(d, reach);
      R.tiled.add(BOX, mat, at(cx, -0.05, cz, 0, gw, 0.1, gd));
      groundOut = null;
    };
    if (!world) groundOut(null);
  } else {
    const H = d.ceiling;
    const mat = tiledPaint(kit.mats, `c137-${id}-floor`, 256, floorTile, floor ?? specks('#bfb6a6', ['#b0a796', '#cbc3b4']), { color: 0xffffff });
    R.tiled.add(BOX, mat, at(cx, -0.05, cz, 0, A.x1 - A.x0 + 0.4, 0.1, A.z1 - A.z0 + 0.4));
    ceilings(R, [[A.x0 - 0.2, A.x1 + 0.2, A.z0 - 0.2, A.z1 + 0.2]], H, ceiling);
    const w = { color: wall, skirt, h: wallH ?? H, ...(dado && { dado }) };
    const F = R.fixed;
    // (with windows where its world has them: the world outside shows through)
    wallLine(R, F, [A.x0, A.z0 - 0.2], [A.x0, A.z1 + 0.2], { ...w, into: [1, 0] }, wallOpenings(world, 'w', d));
    wallLine(R, F, [A.x1, A.z0 - 0.2], [A.x1, A.z1 + 0.2], { ...w, into: [-1, 0] }, wallOpenings(world, 'e', d));
    wallLine(R, F, [A.x0 - 0.2, A.z0], [A.x1 + 0.2, A.z0], { ...w, into: [0, 1] }, wallOpenings(world, 'n', d));
    wallLine(R, F, [A.x0 - 0.2, A.z1], [A.x1 + 0.2, A.z1], { ...w, into: [0, -1] }, wallOpenings(world, 's', d));
    // and a sky out there, for a room with a world outside
    if (world?.outside === 'ground') {
      sky = makeSky(560, world.sky, id);
      R.group.add(sky.dome);
      R.noInk.push(sky.dome);
    }
  }

  // ── the portal home, turned to the camera, shrinking away while the camera's on it ──
  const portalMat = R.own(kit.portal());
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.3), portalMat);
  portal.position.set(d.back.x, 1.75, d.back.z);
  R.add(portal, { ink: false });
  R.tick((t, dt, state, camera) => {
    if (!camera) return;
    const pd = Math.hypot(camera.position.x - portal.position.x, camera.position.z - portal.position.z);
    portal.rotation.y = Math.atan2(camera.position.x - portal.position.x, camera.position.z - portal.position.z);
    portalMat.uniforms.open.value = Math.min(1, Math.max(0, (pd - 2.2) / 2.4));
    portalMat.uniforms.t.value = t;
  });

  // ── the cast ──
  const fetched = new Map();
  const load = (kinds) => {
    const key = kinds.join(',');
    if (!fetched.has(key)) {
      // (the run too: a place's hunters run at Morty)
      const clips = kinds.some((k) => RIGGED.has(k)) ? ['idle', 'walk', 'run'] : [];
      fetched.set(
        key,
        kit.need(kinds, { clips }).catch(() => null),
      );
    }
    return fetched.get(key);
  };
  // ── the people who do something (../npc.js): the place's brains ──
  const N = createNpcs({ id, area: d.area, solids: d.solids, hard: hardIn(id), words: { caught: d.caught, spotted: d.spotted } });

  // what a place's game says has happened, said through the render state as
  // the hunters say it (won: its task done, with its achievement if it has
  // one; lost: caught, back at the way in, which calms the place and starts
  // it afresh): the game, marked told once its loss is said
  const told = (news, game, { task, who, lost, unlock = null }, state) => {
    if (news === 'done') state.emit?.('done', { area: id, task, unlock });
    if (news !== 'caught') return game;
    state.emit?.('caught', { area: id, who, text: lost });
    return { ...game, told: true };
  };
  // and a place's achievement handed over once while its task is done (done
  // before its game was built: the vat's, the cable studio's; or won over the
  // page: Get Schwifty's; or a duel's, won or done before: its hunter's
  // `hunt.duel`; or a task's own, however it was done: the place's
  // `achieve`), said as a win
  const granted = new Set();
  const grant = ({ task, unlock = null }, done, state) => {
    if (!done || !unlock || granted.has(task) || state.fading) return;
    granted.add(task);
    state.emit?.('done', { area: id, task, unlock });
  };

  // (something gone wrong in the run under way: a wrong Jerry, a set gone dark, a fall, a catch a spare
  // heart forgave; the record's, below)
  let hurt = false;
  // what's owned at Rick's bench, as the games take it (../../adventure/perks.js's perksOf, handed in on
  // the render state as `perks` by whoever owns the purse; none till then): each game's dealt with it
  let perks = null;
  let perksSeen = 'null';
  // every game's deal drawn from a seeded random (../../../../lib/seeded.js, the cabinet's own): a run
  // a seed, from `seedBase` (the clock's, or a day's: the Rift of the day) and how many it's dealt
  let seedBase = Date.now() % 2147483647 | 0;
  let dealtN = 0;
  let seedNow = 0;
  // ── the Rift of the day (./rift.js): today's place, once its story's run is
  // behind it (a ring's at once): dealt from the day's seed, its twist on its
  // game, said as he arrives, and its win the day's, for the streak ──
  const rift = riftOf(dayKey());
  let riftSaid = false;
  // (a ring's place has no other game: ./holds.js)
  const riftOn = () => rift.place === id && (replay || Boolean(d.hold));
  const clockShare = () => (riftOn() && rift.modifier.id === 'short' ? CLOCK_SHARE : 1);
  const rng = () => {
    seedNow = ((riftOn() ? rift.seed : seedBase) + Math.imul(dealtN++, 0x9e3779b1)) | 0;
    return seeded(seedNow);
  };
  // (its task done: the game dealt as a replay, a step harder: ./records.js's REPLAY)
  let replay = false;

  // ── a place run on power (../games/power.js, place.js's `power`): its run,
  // stepped in the place's own update; its spots tell it (`power-take`,
  // `power-give`); it says what's happened through the render state as the
  // hunters do (won: the task done; lost: caught, back at the way in, which
  // calms the place and starts it afresh). Dealt afresh once won, to run
  // again (below, `recorded`). The builder may hand it a glow to light with
  // the charge (`power({ glow })`). ──
  const pw = d.power;
  const fresh = () => newPower({ need: pw.need, charge: pw.s * clockShare(), perks, ...(replay && { ramp: REPLAY.ramp }) });
  let run = pw ? fresh() : null;
  let asked = {};
  let glow = null;
  const powered = (t, dt, state) => {
    const done = (state.done ?? []).includes(pw.task);
    if (!state.fading) {
      run = stepPower(run, asked, dt);
      asked = {};
      run = told(powerNews(run, { done, fading: false }), run, pw, state);
    }
    if (!glow) return;
    const share = run.phase !== 'run' ? (run.phase === 'lost' ? 0 : 1) : run.charge / run.max;
    const blink = run.phase === 'run' && share < POWER.low ? 0.65 + 0.35 * Math.sin(t * 10) : 1;
    glow.material.color.setScalar(Math.max(0.15, share) * blink);
  };

  // ── a place run on a deal (../games/deal.js, place.js's `deal`): each of
  // its things' spots queues a use (`deal-<id>`: two presses in one frame
  // are both kept), stepped in the place's own update and said as power's
  // run is. Dealt afresh, curses and all, whenever the place calms. ──
  const dl = d.deal;
  const dealt = () => newDeal({ items: dl.items, need: dl.need, looks: dl.looks, bad: Array.isArray(dl.bad) ? dl.bad : curse(dl.items, dl.bad, rng()), perks, ...(replay && { push: REPLAY.push }) });
  let deal = dl ? dealt() : null;
  let used = [];
  const dealing = (dt, state) => {
    const done = (state.done ?? []).includes(dl.task);
    if (state.fading) {
      used = [];
      return;
    }
    // (this frame's events, the presses' and the window's: the record reads them, `spared`)
    const events = [];
    for (const u of used.splice(0)) {
      deal = stepDeal(deal, { use: u });
      events.push(...deal.events);
    }
    // (a replay's window to push your luck: its clock, and what it came to said)
    deal = stepDeal(deal, {}, dt);
    events.push(...deal.events);
    deal = { ...deal, events };
    for (const e of events) {
      if (e.type === 'bust') state.emit?.('note', { area: id, text: REPLAY.words.bust, bad: true });
      if (e.type === 'banked' && e.extra > 0) state.emit?.('note', { area: id, text: REPLAY.words.banked(e.extra) });
    }
    deal = told(dealNews(deal, { done, fading: false }), deal, dl, state);
  };

  // ── a place run on a freeze (../games/freeze.js, place.js's `freeze`):
  // stepped in the place's own update on Morty's own motion (the render
  // state's), its spot's press the jump in (`freeze-in`, with the builder's
  // splash); said as power's run is, the win with its achievement; its
  // lookouts turned where the game says the buyers' eyes are. (Its task done
  // before the game was built, its achievement is handed over on the visit.) ──
  const fz = d.freeze;
  let still = fz ? newFreeze({ perks }) : null;
  let jumped = false;
  let splash = null;
  let finished = false; // (its task done and no run under way: the vat's just a vat to jump in)
  const freezing = (dt, state) => {
    const done = (state.done ?? []).includes(fz.task);
    grant(fz, done, state);
    if (!state.fading) {
      still = stepFreeze(still, { moving: moving(state.morty), jumped }, dt);
      still = told(freezeNews(still, { done, fading: false }), still, fz, state);
    }
    finished = done && (still.phase === 'idle' || still.phase === 'won');
    jumped = false;
    N.lookout(freezeEyes(still));
  };

  // ── a place run on a find (../games/find.js, place.js's `find`): each
  // candidate's spot queues a use (`find-<id>`), stepped at no time in the
  // place's own update, then the clock; said as power's run is, the win
  // with its achievement. Ours dealt afresh whenever the place calms. ──
  const fd = d.find;
  const sought = () => {
    const r = rng();
    const ours = fd.ours ?? pickOurs(fd.items, r);
    return newFind({ items: fd.items, ours, s: fd.s * clockShare(), cost: fd.cost, perks, ...(replay && { decoys: pickDecoys(fd.items, ours, REPLAY.decoys, r) }) });
  };
  let search = fd ? sought() : null;
  let asks = [];
  const finding = (dt, state) => {
    const done = (state.done ?? []).includes(fd.task);
    if (state.fading) {
      asks = [];
      return;
    }
    for (const u of asks.splice(0)) {
      search = stepFind(search, { use: u }, 0);
      // (a wrong one taken: the time it cost is heard as well as seen, and the run's not clean)
      if (search.events.some((e) => e.type === 'wrong')) {
        state.emit?.('miss', { area: id });
        hurt = true;
      }
    }
    search = stepFind(search, {}, dt);
    search = told(findNews(search, { done, fading: false }), search, fd, state);
  };

  // ── a place run on a sequence (../games/sequence.js, place.js's
  // `sequence`): each set's spot queues a use (`sequence-<id>`), its start
  // spot a start (`sequence-start`), stepped at no time in the place's own
  // update, then the clock; said as power's run is, the win with its
  // achievement, a set gone dark heard as a find's wrong pick is, a set used
  // before the countdown answered with the place's `early`. Its running
  // order dealt afresh whenever the place calms; the builder's lamps
  // (`sequence({ lamps })`: a set's id to its glow) lit as their sets go on,
  // and every one once its task's done. With `before`, its countdown waits
  // for the place's collect (the `collected` it's told: Heist-Con's crew). ──
  const sq = d.sequence;
  // (once its task's done, the place's collect needn't come again: the crew's been in; and
  // it's a memory game, its order shown and then hidden, a set longer for each win this visit)
  let sqDone = false;
  let sqWins = 0;
  const aired = () => {
    const n = sqDone ? memoryLength({ need: sq.need, items: sq.items.length, wins: sqWins }) : sq.need;
    return newSequence({ items: sq.items, order: sq.order ?? (sqDone ? memoryOrder : runningOrder)(sq.items, n, rng()), s: sq.s * clockShare(), start: Boolean(sq.start), ready: !sq.before || sqDone, perks, ...(sqDone && { show: SEQUENCE.show }) });
  };
  let airing = sq ? aired() : null;
  let switched = [];
  let lamps = null;
  let woundUp = false; // (its task done: no meter but a run's, even with no start spot; set in the update, people in or not)
  const labels = Object.fromEntries(d.hotspots.map((h) => [h.id, h.label]));
  const sequencing = (dt, state) => {
    const done = (state.done ?? []).includes(sq.task);
    grant(sq, done, state);
    if (done && !sqDone) {
      sqDone = true;
      if (airing.phase === 'idle') airing = aired();
    }
    // (`hunt`: the place's hunters after him while the clock runs, home when it stops: Gear World's police)
    if (sq.hunt) {
      const on = airing.phase === 'run' && !showing(airing); // (not while it shows its order: he's watching)
      if (N.hunting !== on) N.hunt(on);
    }
    if (lamps) {
      const lit = litSets(airing, done && airing.phase !== 'run');
      for (const [set, lamp] of Object.entries(lamps)) lamp.material.color.setScalar(lit.includes(set) ? 1 : 0.15);
    }
    if (state.fading) {
      switched = [];
      return;
    }
    for (const press of switched.splice(0)) {
      airing = stepSequence(airing, press, 0);
      if (airing.events.some((e) => e.type === 'dark')) {
        state.emit?.('miss', { area: id });
        hurt = true;
      }
      // (the clock started where the place has hunters on it: they've heard)
      if (sq.spotted && airing.events.some((e) => e.type === 'start')) state.emit?.('spotted', { area: id, who: null, text: sq.spotted });
      // (a set used before the countdown says so, over its own line; before the place's say-so, what it's waiting on)
      if (sq.early && airing.events.some((e) => e.type === 'early')) state.emit?.('note', { area: id, text: sq.before && !airing.ready ? sq.before : sq.early });
      // (the start before the place's collect is in says so, over its own line: Heist-Con's crew)
      if (sq.before && airing.events.some((e) => e.type === 'wait')) state.emit?.('note', { area: id, text: sq.before });
    }
    airing = stepSequence(airing, {}, dt);
    airing = told(sequenceNews(airing, { done, fading: false }), airing, sq, state);
  };

  // ── a place run on a climb (../games/climb.js, place.js's `climb`): its
  // ledges stood on however high (../rules.js), stepped in the place's own
  // update on Morty's own position, as the freeze is; said as power's run is,
  // the win with its achievement, a fall from high said as a note. Dealt
  // afresh whenever the place calms, so its stairs keep still for their lag
  // again. The builder's stairs (`climb({ stairs })`: a stair's id to its
  // figure) are posed by their mood, and sway at rest once the task's done. ──
  const cb = d.climb;
  const ledges = cb ? d.solids.filter((s) => s.ledge).map((s) => ({ ...s, kind: s.r != null ? 'circle' : 'box' })) : [];
  const foot = cb ? (d.hotspots.find((h) => h.id === cb.foot) ?? null) : null;
  const climbed = () => newClimb({ ledges, stairs: cb.stairs, top: cb.top, foot: foot && { x: foot.x, z: foot.z }, picks: cb.picks ?? [], perks });
  let ascent = cb ? climbed() : null;
  let picking = []; // (things picked up at their spots, `climb-pick-<id>`, taken one a frame)
  let stairs = null;
  let shown = 0; // (the time they're posed at: the game's, running on through a bite, ../games/climb.js's poseTime)
  let topped = false; // (its task done: no meter but a run's; set in the update, people in or not)
  // a stair goblin as its stair's mood has it: still at rest; a shiver, a fast
  // shake a little wider; the bite, two snaps down and round; or, the task
  // done, a slow sway (its group's own turn and size kept as its rest)
  const pose = (g, p, t) => {
    if (!g) return;
    const rest = (g.userData.rest ??= { ry: g.rotation.y, s: g.scale.x });
    let ry = rest.ry;
    let wide = 1;
    let tall = 1;
    if (!p) ry += 0.05 * Math.sin(1.5 * t);
    else if (p.mood === 'shiver') {
      const w = Math.sin(18 * Math.PI * p.k);
      ry += 0.12 * w;
      wide = 1 + 0.04 * Math.abs(w);
    } else if (p.mood === 'bite') {
      tall = 1 - 0.18 * Math.abs(Math.sin(2 * Math.PI * p.k));
      ry += 0.25 * Math.sin(4 * Math.PI * p.k);
    }
    g.rotation.y = ry;
    g.scale.set(rest.s * wide, rest.s * tall, rest.s * wide);
  };
  const climbing = (t, dt, state) => {
    const done = (state.done ?? []).includes(cb.task);
    grant(cb, done, state);
    if (state.fading) picking = [];
    else {
      // (a stair whose figure never stood, its model not loaded, is unseen: it never bites)
      ascent = stepClimb(ascent, { morty: state.morty, pick: picking.shift() ?? null, tame: cb.stairs.filter((st) => !stairs?.[st.id]).map((st) => st.id) }, dt);
      if (ascent.events.some((e) => e.type === 'fell')) {
        if (cb.fell) state.emit?.('note', { area: id, text: cb.fell });
        hurt = true;
      }
      ascent = told(climbNews(ascent, { done, fading: false }), ascent, cb, state);
    }
    shown = poseTime(shown, ascent, dt);
    // (done, and no run under way: the stairs sway at rest)
    const resting = done && ascent.phase !== 'run' && ascent.phase !== 'lost';
    if (stairs) cb.stairs.forEach((st, i) => pose(stairs[st.id], resting ? null : stairPose({ ...ascent, t: shown }, i), t));
  };

  // ── a place whose song is played over the page (place.js's `rhythm`):
  // its achievement handed over once its task's done; and any place's crowd
  // cheering its game won (../games/cheer.js): its gatherings hop on a beat
  // a while from the frame the game's task is done (the show's, once it
  // closes), started afresh whenever the place calms ──
  const rh = d.rhythm;
  const duellist = d.people.find((p) => p.ai?.hunt?.duel) ?? null;
  const du = duellist?.ai.hunt.duel ?? null; // (a duel's: its `unlock` handed over once its task's done)
  const ach = d.achieve ? { task: d.achieve, unlock: d.achieve } : null; // (a task's own, however it's done: place.js's `achieve`)
  const gameTask = cheerTask(d); // (its game's, or its duel's: ../games/cheer.js)
  let cheer = newCheer();

  // ── the place's hunters after Morty (`hunt(on)`: the ring stepped into,
  // the last pod freed). A duel called with no duellist stood, his model not
  // loaded, has nobody to come: he's told to reload, once, after the line
  // that called him (checked once the cast's in: one still on its way may
  // yet come; and never once the duel's won) ──
  const unloaded = duellist && `${d.say[duellist.id]?.who ?? nameOf(duellist.who ?? duellist.id)} didn’t load: reload the page for the fight.`;
  let called = false;
  const hunt = (on = true) => {
    N.hunt(on);
    called = on && Boolean(du);
  };

  // ── the place's record (./records.js): its game's run timed while it's
  // under way, marked seen once a hunter comes for him on his own (not those
  // the game sends: Gear World's police, a duel) and hurt once something
  // goes wrong (`hurt`, above); its win kept as a run (and, a replay's,
  // said as a note: a first win's toast is the story's); and, its task done, the game dealt again to run
  // once more, when ./records.js's rearms says (a freeze, on the next visit) ──
  // ── a place's ring to hold (../games/hold.js, ./holds.js's `hold`): its spot's
  // press starts it (`hold-start`); it fills while Morty stands in the ring, his
  // feet on the ground, and drains out of it; the place's hunters come for him
  // while it runs (a catch, the place's own, is its loss, which calms the place
  // and starts it afresh); full, it's won, with no task done: its run kept. The
  // ring is drawn on the ground, flat, and filled as it fills. ──
  const hd = d.hold ?? null;
  const freshHold = () => newHold({ s: hd.s, perks });
  let holding = hd ? freshHold() : null;
  let holdPress = false;
  let holdFill = null;
  let holdOn = false; // (its hunters set on him)
  if (hd) {
    const rim = new THREE.Mesh(new THREE.RingGeometry(hd.r - 0.12, hd.r, 48), R.own(new THREE.MeshBasicMaterial({ color: 0xc9ff5a, side: THREE.DoubleSide })));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(hd.x, 0.03, hd.z);
    R.add(rim, { ink: false });
    holdFill = new THREE.Mesh(new THREE.CircleGeometry(hd.r - 0.12, 48), R.own(new THREE.MeshBasicMaterial({ color: 0xc9ff5a, transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
    holdFill.rotation.x = -Math.PI / 2;
    holdFill.position.set(hd.x, 0.02, hd.z);
    holdFill.scale.setScalar(0.001);
    R.add(holdFill, { ink: false });
  }
  const holdingStep = (dt, state) => {
    const m = state.morty;
    const inside = Boolean(m) && !m.air && Math.hypot(m.x - hd.x, m.z - hd.z) <= hd.r;
    if (!state.fading) holding = stepHold(holding, { start: holdPress, inside }, dt);
    holdPress = false;
    told(holdNews(holding), holding, hd, state);
    // (its hunters set on him one by one as it fills, the farthest first, and all called home once it's over)
    const hunters = N.npcs.filter((n) => n.ai.hunt && !n.ai.hunt.duel && !n.dead);
    if (holding.phase === 'run') {
      const m2 = state.morty;
      const far = m2 ? [...hunters].sort((a, b) => Math.hypot(b.c.group.position.x - m2.x, b.c.group.position.z - m2.z) - Math.hypot(a.c.group.position.x - m2.x, a.c.group.position.z - m2.z)) : hunters;
      const pace = riftOn() && rift.modifier.id === 'swarm' ? RELEASE_PACE : 1;
      far.slice(0, released(Math.min(1, holding.fill * pace), far.length)).forEach((n) => (n.hunting = true));
      holdOn = true;
    } else if (holdOn) {
      holdOn = false;
      N.hunt(false);
    }
    holdFill.scale.setScalar(Math.max(0.001, holding.fill));
  };

  const kind = pw ? 'power' : dl ? 'deal' : fz ? 'freeze' : fd ? 'find' : sq ? 'sequence' : cb ? 'climb' : hd ? 'hold' : null;
  const par = parOf(d);
  let tally = newRun();
  let recorded = false;
  const game = () => run ?? deal ?? still ?? search ?? airing ?? ascent ?? holding;
  // (a hold's hunters are the game's own: no part of being seen)
  const seen = () => kind !== 'hold' && !N.hunting && N.npcs.some((n) => n.hunting && !n.ai.hunt?.always && !n.ai.hunt?.duel);
  const keeping = (dt, state) => {
    let g = game();
    // (its task done: dealt again as a replay, while it waits to start)
    if (!replay && (state.done ?? []).includes(d[kind].task)) {
      replay = true;
      if (g.phase === 'idle') {
        afresh();
        g = game();
      }
    }
    // (today's Rift here: said as the place is reached, its first frame deciding, and never later in
    // the visit: a story's win that makes it a replay has its own closing line to say)
    if (!riftSaid) {
      riftSaid = true;
      if (riftOn()) state.emit?.('note', { area: id, text: rift.modifier.line, after: true });
    }
    // (perks bought since the game was dealt: dealt again with them, while it waits to start)
    const now = JSON.stringify(state.perks ?? null);
    if (now !== perksSeen) {
      perksSeen = now;
      perks = state.perks ?? null;
      if (g.phase === 'idle') {
        afresh();
        g = game();
      }
    }
    // (a catch a spare heart forgave: heard as a miss, and the run's not clean)
    if (g.events?.some((e) => e.type === 'spared')) {
      state.emit?.('miss', { area: id });
      hurt = true;
    }
    // (a memory game's showing is no part of the run's time: the clock's still)
    const watching = g === airing && airing.show && airing.phase === 'run' && !hidden(airing);
    tally = tallyRun(tally, { phase: watching ? 'idle' : g.phase, dt, seen: seen(), hurt });
    hurt = false;
    // (a hold is no story task: its runs are all its own)
    const done = kind === 'hold' || (state.done ?? []).includes(d[kind].task);
    if (g.phase === 'won' && !recorded && !state.fading) {
      recorded = true;
      const r = endRun(tally, par);
      const kept = writeBest(id, r);
      state.emit?.('won', { area: id, again: done }); // (a replay's win pays its repeat and today's Encore contract: ../../adventure/purse.js's won)
      // (said for a replay's win; a first win's is the story's to say, and a note behind it would push it off the toast)
      if (done) {
        state.emit?.('note', { area: id, text: recordLine(r, kept, par), after: true });
        if (sq) sqWins += 1; // (a replay's memory game a set longer next time)
      }
      // (today's Rift won: the day's, once, for the streak)
      if (riftOn()) {
        const w = winRift(rift.day);
        if (w.kept) state.emit?.('note', { area: id, text: riftWonLine(w), after: true });
      }
    }
    if (recorded && done && rearms(kind, { morty: state.morty })) afresh();
  };

  // (its game started afresh, and its run)
  const afresh = () => {
    if (pw) {
      run = fresh();
      asked = {};
    }
    if (dl) {
      deal = dealt();
      used = [];
    }
    if (fz) {
      still = newFreeze({ perks });
      jumped = false;
    }
    if (fd) {
      search = sought();
      asks = [];
    }
    if (sq) {
      airing = aired();
      switched = [];
    }
    if (cb) {
      ascent = climbed();
      picking = [];
    }
    if (hd) {
      holding = freshHold();
      holdPress = false;
    }
    tally = newRun();
    hurt = false;
    recorded = false;
  };
  // (calmed: its people home, and its game started afresh)
  const calm = () => {
    riftSaid = false;
    N.calm();
    called = false;
    sqWins = 0;
    afresh();
    cheer = newCheer();
  };

  // one of the cast at (x, z) facing `face`, `h` tall (its own height if not
  // given), gone once `until` is done and till `after` is (`when(state)`, if
  // given, says instead); with `ai`, someone who does something (above);
  // `person`: one of the place's people, who turns their head to Morty as he
  // comes up and talks with their hands when he talks to them (../living.js's
  // attend); null if it won't load
  const residents = [];
  // each one's animator on a share of the frames by where it stands to the
  // camera (./figureClock.js); its brain every frame all the same. Turned
  // over once a frame, before any figure's tick (the room's ticks run in the
  // order they were given, and every figure's comes after this). A tick with
  // no camera (the tests') knows no clock: every frame, as before.
  const clock = createFigureClock();
  R.tick((t, dt, state, camera) => clock.frame(camera ?? null));
  const socialCast = () => residents.filter(({ c, n }) => c.group.visible && !n?.dead && !n?.hunting).map(({ c, row }) => ({ ...row, x: c.group.position.x, y: c.group.position.y, z: c.group.position.z }));
  const make = (kind, { x, z, face = 0, h = null, y = 0, until = null, after = null, when = null, onPlace = null, ai = null, id = kind, who = null, name = null, person = false }) => {
    const c = kit.cast?.make?.(kind);
    if (!c) return null;
    if (h) c.group.scale.setScalar(h / c.height);
    c.group.position.set(x, y, z);
    c.group.rotation.y = face + Math.PI / 2;
    R.group.add(c.group);
    const n = ai ? N.add(c, { x, z, y, face, ai, id, who, name }) : null;
    if (person || ai) residents.push({ c, n, row: { id, who: kind, name: who ?? name, ai, rendered: true } });
    const b = person ? {} : null;
    const mem = {}; // (the clock's, of this figure)
    R.tick((t, dt, state, camera) => {
      const done = state?.done ?? [];
      c.group.visible = when ? when(state) : (!until || !done.includes(until)) && (!after || done.includes(after));
      if (!c.group.visible) return;
      // (a hunter after him, a duellist and whoever Morty's talking to: every
      // frame. A hunter at home is a walker like any other till it comes for
      // him, and is posed on the frame it does.)
      const rate = camera ? clock.rate(c.group, (c.height ?? 1.8) * c.group.scale.y, Boolean(n?.hunting || ai?.hunt?.duel || state?.talk?.id === id), mem) : null;
      if (n) {
        n.rate = rate;
        N.step(n, t, dt, state);
      } else {
        c.update?.(t, 0, 0, rate == null ? { dt } : { dt, lodRate: rate });
        if (b) attend(c, b, id, t, state, { y, near: 3 });
      }
    });
    onPlace?.(c);
    return c;
  };
  const placed = [];
  let cast = false; // the place's people stood (./done, below)
  // things to place once their models are in: [kind, at] pairs (`at.onPlace(c)`: told when it's stood)
  const figure = (kind, spot) => placed.push([kind, spot]);
  // the place's people and its crowd, from ./destinations.js (`extras`:
  // what the crowd stands with, as `when` for a crowd that runs off; `who`:
  // more for a person by id, say a `when` of their own)
  const people = ({ extras = {}, who = {} } = {}) => {
    for (const p of d.people) figure(p.who ?? p.id, { x: p.x, z: p.z, y: p.y ?? 0, face: p.face, until: p.until, after: p.after, ai: p.ai ?? null, id: p.id, who: d.say[p.id]?.who ?? null, name: nameOf(p.who ?? p.id), person: true, ...(who[p.id] ?? {}) });
    for (const [i, e] of d.extras.entries()) {
      const name = nameOf(e.kind) ?? (e.kind.startsWith('jerry-') ? 'A Jerry' : null);
      figure(e.kind, { x: e.x, z: e.z, y: e.y ?? 0, face: e.face, h: e.h ?? null, ai: e.ai ?? null, id: `${e.kind}-${i}`, name, person: Boolean(name && e.kind !== 'brainalyzer'), ...extras });
    }
  };

  const done = (light, update) => {
    // the world round it, drawn before the room kit builds; a failure leaves the place as it was
    let round = null;
    if (world) {
      const fogFar = (d.kind === 'room' ? world.fog?.[2] : light?.fog?.[2]) ?? 300;
      try {
        const laid = outskirtsOf(d, world, { tier: kit.fit?.tier ?? kit.tier ?? 'high', fogFar, tris: TRIS });
        if (d.districts) {
          dressDistricts(d, R, plant);
          laid.lots.push(...districtPieces(d));
        }
        laid.lots.push(...scenery);
        laid.props.push(...plantings);
        groundOut?.(laid.reach);
        const fog = d.kind === 'room' ? (world.fog ?? roomFog(d, world, fogFar)) : null;
        if (fog) light = { ...light, fog };
        round = surround({ R, d, kit, blocks: BLOCKS[id] ?? [] }, world, laid);
      } catch (e) {
        groundOut?.(null);
        if (import.meta.env.DEV) console.warn('stage: no world round', id, e);
      }
    }
    const area = R.build({
      light,
      update: (t, dt, state, camera) => {
        sky?.update(t, camera);
        // (a game waits for the place's people: no clock runs, no look is
        // taken, before there's anyone there to see him; but one whose task's
        // done shows no meter while they're on the way)
        if (airing && state) woundUp = (state.done ?? []).includes(sq.task);
        if (ascent && state) topped = (state.done ?? []).includes(cb.task);
        if (run && state && cast) powered(t, dt, state);
        if (deal && state && cast) dealing(dt, state);
        if (still && state && cast) freezing(dt, state);
        if (search && state && cast) finding(dt, state);
        if (airing && state && cast) sequencing(dt, state);
        if (ascent && state && cast) climbing(t, dt, state);
        if (holding && state && cast) holdingStep(dt, state);
        if (kind && state && cast) keeping(dt, state);
        if (rh && state) grant(rh, (state.done ?? []).includes(rh.task), state);
        if (du && state) grant(du, (state.done ?? []).includes(du.task), state);
        // (a duel called with nobody to come: said once the cast's in, behind what's being said)
        if (called && cast && state) {
          called = false;
          if (!(state.done ?? []).includes(du.task) && !N.npcs.some((n) => n.ai.hunt?.duel)) state.emit?.('note', { area: id, text: unloaded, after: true });
        }
        if (ach && state) grant(ach, (state.done ?? []).includes(ach.task), state);
        if (round && gameTask && state) {
          cheer = stepCheer(cheer, { done: (state.done ?? []).includes(gameTask), t });
          if (cheer.hop) round.actions.hop();
        }
        // (its crowd turns to Morty while the place hunts him)
        if (round && state) round.actions.turn(watchOf(world, { hunting: N.hunting || N.npcs.some((n) => n.hunting), morty: state.morty }));
        update?.(t, dt, state, camera);
      },
    });
    // the cast, fetched behind the scenes and stood in place as each arrives
    const kinds = [...new Set(placed.map(([k]) => k))];
    cast = !kinds.length;
    if (kinds.length)
      kit.track(
        Promise.all(kinds.map((k) => load([k]))).then(() => {
          for (const [k, spot] of placed) make(k, spot);
          cast = true; // (stood, or left out if one wouldn't load: the game goes on either way)
        }),
      );
    // (every place settles when Morty leaves it: its hunters go home. A
    // builder adds its own actions to these. `npcs`: where everyone is, for
    // the QA scripts; `fire`, `bodies` and `hit`: Morty's shot in a duel,
    // where it aims, what it can hit, and what it did when it landed; `pause`:
    // the Pause Pellet flicked at the nearest hunter after him, npc.js's.)
    // (a place run on power, a deal, a freeze, a find, a sequence or a climb: its spots, where its game is for the
    // checks, its meter for the HUD, and, in development, a way for the
    // checks to set it)
    // (`posed`: the figures the clock was asked about on the last frame and the animator steps due on it, for the QA scripts)
    area.actions = { calm, posed: () => ({ ...clock.stats }), npcs: N.list, residents: () => socialCast().concat(round?.residents() ?? []), people: N.posts, fire: N.fire, pause: N.pause, bodies: N.bodies, hit: N.hit };
    // (a place run on a game: its run's seed, and in development a way for the checks to set the next ones)
    if (kind) Object.assign(area.actions, { seed: () => seedNow, ...(import.meta.env.DEV && { setSeed: (n) => ((seedBase = n | 0), (dealtN = 0), afresh()) }) });
    // (a place run on a game: its run so far, for the checks)
    if (kind) area.actions.record = () => ({ ...tally, par, recorded });
    // (the sky the house look fogs it into: its own, not Blips and Chitz's; a room's outside's)
    // (the cloud the weather adds over this place's sky: ../airDraw.js)
    if (d.kind === 'outdoor' && sky) area.deck = (k) => sky.setDeck(k);
    if (d.kind === 'outdoor') area.skyLook = d.sky ?? STREET_SKY;
    else if (world?.outside === 'ground') area.skyLook = world.sky ?? STREET_SKY;
    // (its crowd's doings: a hop on a beat, a turn to look, how many stand)
    if (round) Object.assign(area.actions, round.actions);
    if (run)
      Object.assign(area.actions, {
        'power-take': () => (asked.take = true),
        'power-give': () => (asked.give = true),
        power: () => ({ phase: run.phase, charge: run.charge, max: run.max, need: run.need, delivered: run.delivered, carrying: run.carrying, ramp: run.ramp ?? 0 }),
        meter: () => powerReadout(run),
        ...(import.meta.env.DEV && { setPower: (patch) => (run = { ...run, ...patch }) }),
      });
    if (deal)
      Object.assign(area.actions, {
        ...Object.fromEntries(dl.items.map((u) => [`deal-${u}`, () => used.push(u)])),
        deal: () => ({ phase: deal.phase, need: deal.need, looks: deal.looks, left: deal.left, seen: { ...deal.seen }, taken: [...deal.taken], last: deal.last, extra: deal.extra ?? null }),
        meter: () => dealReadout(deal, dl.words),
        ...(import.meta.env.DEV && { setDeal: (patch) => (deal = { ...deal, ...patch }) }),
      });
    if (still)
      Object.assign(area.actions, {
        'freeze-in': () => {
          // (the vat splashes for a jump that takes him in, or any once its task's done)
          if (jumpSplashes(still, { done: finished })) splash?.();
          jumped = true;
        },
        freeze: () => ({ phase: still.phase, eyes: still.eyes, left: still.left, len: still.len, beat: still.beat }),
        // (whether a jump in now would take him, so the vat's long line isn't said before a catch's)
        'freeze-takes': () => jumpSplashes(still, { done: finished }),
        meter: () => freezeReadout(still),
        ...(import.meta.env.DEV && { setFreeze: (patch) => (still = { ...still, ...patch }) }),
      });
    if (search)
      Object.assign(area.actions, {
        ...Object.fromEntries(fd.items.map((u) => [`find-${u}`, () => asks.push(u)])),
        // (never ours: the checks set it, a player finds it)
        find: () => ({ phase: search.phase, left: search.left, len: search.len, heard: [...search.heard], wrong: [...search.wrong], last: search.last, clues: search.decoys ? 2 : 1 }),
        meter: () => findReadout(search, fd.tells),
        ...(import.meta.env.DEV && { setFind: (patch) => (search = { ...search, ...patch }) }),
      });
    if (airing)
      Object.assign(area.actions, {
        ...Object.fromEntries(sq.items.map((u) => [`sequence-${u}`, () => switched.push({ use: u })])),
        'sequence-start': () => switched.push({ start: true }),
        ...(sq.before && { collected: () => switched.push({ ready: true }) }),
        sequence: () => ({ phase: airing.phase, order: [...airing.order], on: airing.on, left: airing.left, len: airing.len, last: airing.last, ready: airing.ready, showing: showing(airing), hidden: hidden(airing) }),
        meter: () => sequenceReadout(woundUp && airing.phase !== 'run' ? null : airing, labels, sq.words),
        // (in development, the builder's lamps by set too: lit 1, dark 0.15)
        ...(import.meta.env.DEV && { setSequence: (patch) => (airing = { ...airing, ...patch }), lamps: () => Object.fromEntries(Object.entries(lamps ?? {}).map(([u, l]) => [u, l.material.color.r])) }),
      });
    if (holding)
      Object.assign(area.actions, {
        'hold-start': () => (holdPress = true),
        hold: () => ({ phase: holding.phase, fill: holding.fill, inside: holding.inside }),
        meter: () => holdReadout(holding),
        ...(import.meta.env.DEV && { setHold: (patch) => (holding = { ...holding, ...patch }) }),
      });
    if (ascent)
      Object.assign(area.actions, {
        ...Object.fromEntries((cb.picks ?? []).map((u) => [`climb-pick-${u}`, () => picking.push(u)])),
        climb: () => ({ phase: ascent.phase, t: ascent.t, on: ascent.on, stand: ascent.stand, near: ascent.near, moods: moods(ascent), picked: [...ascent.picked] }),
        meter: () => climbReadout(topped && ascent.phase !== 'run' ? null : ascent, cb.words),
        ...(import.meta.env.DEV && { setClimb: (patch) => (ascent = { ...ascent, ...patch }) }),
      });
    return area;
  };
  // (`taken()`: what a deal's had off the shelves this run, for the builder to take away;
  // `picked()`: what a climb's had picked up this run, Bird World's crystals, for it to hide)
  return { R, d, A, cx, cz, P, plant, setPiece, figure, people, done, hunt, npcs: N.npcs, calm, power: (o) => (glow = o.glow ?? null), freeze: (o) => (splash = o.splash ?? null), sequence: (o) => (lamps = o.lamps ?? null), climb: (o) => (stairs = o.stairs ?? null), taken: () => deal?.taken ?? [], picked: () => ascent?.picked ?? [], grant };

}
