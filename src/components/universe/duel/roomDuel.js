// The duel in a room: Vader (you) against the Seven Forms game's duelist,
// on the rules (lib/combat/sevenFormsFight.js through ./duelRun.js), each
// figure posed by the fight (./duelFighter.js), the camera over your
// shoulder (./duelCamera.js), your hands read from keys, mouse, pad or touch
// (./duelInput.js). A room hands it its scene and camera and steps it a
// frame at a time while the fight is on; the room draws the picture. The
// training room aboard the Star Destroyer is the first (runtime/imperial/
// training.js, lent this module by the page, as the galaxy's fleet is).
//
// Each holds a lightsaber (lib/three/saberBlade.js: its hilt modelled in
// Blender where the figure names one, filmic dual-core white-hot plasma,
// Fresnel aura, Catmull-Rom swing ribbon and dynamic bounce lights), gripped
// inside the closed palm; Vader's crimson, the duelist's azure, with single,
// double, dual and crossguard stance support. The blades are lit as the bout
// begins (yours, then theirs: the snap-hiss and its flare) and put away when
// it is won or left. Where blades meet (parry, block, guard break or crush),
// molten sparks and an incandescent clash starburst erupt from the contact
// point, tactile hit-stop freezes the clash for ~55-85 ms while sparks fly,
// and directional camera impulse, a micro-zoom and brief guard-break
// slow-motion sell the weight.
//
// A strike coming at you is told on the striker's blade (sevenFormsHud.js's
// tellLook): it flares as the wind-up eases in, brightest at the moment to
// answer, and one that cannot be blocked pulses gold over its colour. A parry
// that opens the riposte rings a chord and surges your blade white. The Force
// ripples the air, sounds, and dollies the camera when it is yours
// (./duelForce.js); a finisher turns the camera round the two (./duelCamera.js).
// B sends the duelist to stand and sets the training remote on you
// (./trainingRemote.js): its bolts are turned on your guard by deflectBolt.
//
//   START: { you, foe } where each stands as the fight begins ([x, z], the room's metres)
//   STEP: the rules' longest step (s): a slow frame is fought in steps no longer
//   BLADES: [Vader's, the duelist's] blade colours
//   LIGHT_AT: [yours, theirs] s after the bout begins each blade is lit
//   LUNGE, lungeFor(view, dist) → m: how far an attacker is drawn toward its foe (pure)
//   impactFor(event) → ./duelImpact.js's, pure
//   contact(a, b) → { at: [x, y, z], s, t, dist } where two blades ([base, tip] each) come nearest, pure
//   tellFlare(look, t) → { flash, gold } a tell's look on the striker's blade at time t, pure
//   createRoomDuel({ scene, camera, canvas, level, reduced, seed, brain, watch, styles, base, drill, onStop })
//     → Promise<duel | null>   null: a figure would not load
//     duel: { step(dt, { key, stick }) → { events, over }, deflectBolt(i, at, dir), drill(on?), note(), stop(), dispose(),
//       run, fighters, blades, offBlades, remote, view() }

import * as T from 'three';
import { rootAt } from '../../../lib/three/sevenFormsAnim';
import { createSaberBlade } from '../../../lib/three/saberBlade';
import { createSaberSparks } from '../../../lib/three/saberSparks';
import { createFeel } from '../../../lib/three/feel';
import { hudOf, tellLook } from '../../../lib/combat/sevenFormsHud';
import { createKick } from '../../../lib/feel/felt';
import { segSeg } from '../../../lib/combat/bolt';
import { FORMS, deflectDetail } from '../../../lib/combat/sevenForms';
import { view as rulesView } from '../../../lib/combat/sevenFormsFight';
import { seeded } from '../../../lib/seeded';
import { BODY, createDuelRun } from './duelRun';
import { loadFighter } from './duelFighter';
import { createGuard } from './duelGuard';
import { RETRACT, createDuelSound } from './duelSound';
import { FRAME, createDuelCamera } from './duelCamera';
import { createDuelInput } from './duelInput';
import { impactFor } from './duelImpact';
import { createForceRipples, forceLook } from './duelForce';
import { createTrainingRemote } from './trainingRemote';

export { impactFor };

export const START = Object.freeze({ you: Object.freeze([0, 2.6]), foe: Object.freeze([0, -0.4]) });
export const STEP = 1 / 60;
const AFTER = 3.5; // s the fight stays on after its last blow, for the fall
export const BLADES = Object.freeze(['crimson', 'azure']);
const MEET = new Set(['parry', 'block', 'guardBroken', 'crushed']);
const WHITE_HOT = new T.Color(1, 0.96, 0.86);
const POSTURE_GOLD = new T.Color(1, 0.86, 0.48);
const BOLT_RED = new T.Color(1, 0.36, 0.18);
const TELL_GOLD = new T.Color(1, 0.72, 0.22);
export const LIGHT_AT = Object.freeze([0.35, 0.65]);

// a tell on the striker's blade: its flash by the look's flare, and an unblockable's gold pulsing over it
export function tellFlare(look, t) {
  if (!look) return { flash: 0, gold: 0 };
  const warn = look.tint === 'warning';
  const pulse = warn ? 0.5 + 0.5 * Math.sin(t * (look.late ? 38 : 22)) : 1;
  return { flash: Math.min(1.2, look.flare * (look.late ? 1.15 : 0.8)) * (warn ? 0.6 + 0.4 * pulse : 1), gold: warn ? (0.45 + 0.55 * pulse) * look.flare : 0 };
}

// the lunge (m, s, 1/s): an attacker within LUNGE.lead s of its live edge is drawn toward its foe, at
// most LUNGE.most, to stand LUNGE.meet from it as the blow lands; eased in fast and back out slower
export const LUNGE = Object.freeze({ meet: 1.75, most: 1.0, lead: 0.35, in: 14, out: 4 });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
export function lungeFor(v, dist) {
  if (!v.attacking || v.edgeT > v.liveEnd + 0.1) return 0;
  return Math.min(LUNGE.most, Math.max(0, dist - LUNGE.meet)) * clamp01(1 - v.timeToHit / LUNGE.lead);
}

export function contact([a0, a1], [b0, b1]) {
  const c = segSeg(a0, a1, b0, b1);
  const p = [0, 1, 2].map((i) => a0[i] + (a1[i] - a0[i]) * c.s);
  const q = [0, 1, 2].map((i) => b0[i] + (b1[i] - b0[i]) * c.t);
  return { at: [0, 1, 2].map((i) => (p[i] + q[i]) / 2), s: c.s, t: c.t, dist: c.dist };
}

export async function createRoomDuel({
  scene,
  camera,
  canvas = null,
  level = 'high',
  reduced = false,
  seed = 7,
  brain = 1,
  watch = false,
  styles = ['single', 'single'],
  base,
  drill: drillAtStart = false,
  onStop = () => {},
}) {
  const [you, foe] = await Promise.all([loadFighter('vader', { base }), loadFighter('duelist', { base })]);
  if (!you || !foe) {
    you?.dispose();
    foe?.dispose();
    return null;
  }
  const fighters = [you, foe];
  const run = createDuelRun({
    a: { who: 'vader', pos: [...START.you] },
    b: { who: 'default', pos: [...START.foe] },
    level: brain,
    rng: seeded(seed),
    watch,
    rootOf: (i, clip, t) => {
      const c = fighters[i].anim.clips[clip];
      return c ? rootAt(fighters[i].anim, c, t) : [0, 0];
    },
  });
  scene.add(you.root, foe.root);
  const bladeStyles = [styles[0] ?? 'single', styles[1] ?? 'single'];
  // (each figure's own hilt where it names one; the blades start put away, and are lit as the bout begins)
  const blades = BLADES.map((c, i) => createSaberBlade(scene, { color: c, level, seed: seed + i * 17, style: bladeStyles[i], hiltUrl: fighters[i].hiltUrl ?? null }));
  const offBlades = BLADES.map((c, i) => (bladeStyles[i] === 'dual' ? createSaberBlade(scene, { color: c, level, seed: seed + i * 17 + 71, style: 'dual' }) : null));
  for (const b of [...blades, ...offBlades]) {
    if (!b) continue;
    b.retract();
    b.update(1, 0);
  }
  const lightOf = blades.map((b) => b.lights.map((l) => l.color.clone()));
  const lit = [false, false];
  let putAwayAt = Infinity;
  let lastCallout = null; // { text, tone, at }
  let bindActive = false;
  const fx = createSaberSparks(scene, { level, seed: seed + 3 });
  const ripples = createForceRipples(scene);
  const remote = createTrainingRemote(scene, { level, seed: seed + 29 });
  let drilling = false;
  let riposteWas = false;
  let finisherOffAt = Infinity;
  let surge = 0; // your blade's riposte surge, 1 → 0
  const feel = createFeel({ seed: seed + 13, calm: reduced, baseFov: FRAME.fov, offset: 0.085 });
  const kick = createKick({ calm: reduced });
  const grips = fighters.map(() => ({ at: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }));
  const offGrips = fighters.map(() => ({ at: new T.Vector3(), dir: new T.Vector3(), palm: new T.Vector3() }));
  const guards = fighters.map((f) => createGuard(f.rig));
  const stateOf = (f) => (f.hp <= 0 ? 'dead' : f.dodgeT > 0 ? 'dodging' : f.state);
  const seg = (i) => [blades[i].seg.a.toArray(), blades[i].seg.b.toArray()];
  const v3 = new T.Vector3();
  const way = new T.Vector3();
  const color = new T.Color();
  const scorched = [new T.Vector3(99, 0, 99), new T.Vector3(99, 0, 99)];
  let clock = 0;
  let touching = 0;
  let hitStopT = 0;
  let slowT = 0;
  let slowScale = 1;
  const gaps = []; // how far apart the drawn blades were at each meeting the fight called (m), for the checks
  const sound = watch ? null : createDuelSound(2);
  const onScreen = new T.Vector3();
  const lastKick = { yaw: 0, pitch: 0 };

  const applyImpact = (imp, dirVec) => {
    if (!imp) return;
    if (imp.hitStop > 0) hitStopT = Math.max(hitStopT, imp.hitStop);
    if (imp.slow > 0) {
      slowT = Math.max(slowT, imp.slow);
      slowScale = Math.min(slowScale, imp.slowScale);
    }
    if (imp.trauma > 0) feel.trauma(imp.trauma);
    if (imp.fovPunch) feel.punch(imp.fovPunch);
    if (imp.kickDeg > 0) {
      const dx = dirVec && dirVec.lengthSq() > 1e-6 ? dirVec.x : 0.7;
      const dy = dirVec && dirVec.lengthSq() > 1e-6 ? dirVec.y : 0.5;
      kick.add(dx, dy, imp.kickDeg);
    }
  };

  // the blades in the hands, and what the fight's blows leave
  const draw = (dt, events, frozen = false) => {
    clock += dt;
    const hud = hudOf(run.duel, 0);
    if (!frozen) {
      // the guards first (each meets the other's blade as it was last drawn), then the blades in the hands
      const rules = run.duel.f;
      const leftWeights = fighters.map((f, i) => {
        const res = guards[i].step(dt, clock, {
          index: i,
          frame: { pos: [f.root.position.x, f.root.position.z], yaw: f.root.rotation.y, height: f.height },
          state: stateOf(rules[i]),
          form: FORMS[rules[i].formIndex].name,
          me: rulesView(rules[i]),
          foe: rulesView(rules[1 - i]),
          foeGuarding: guards[1 - i].threat,
          foeBlade: { a: blades[1 - i].seg.a, b: blades[1 - i].seg.b, on: blades[1 - i].on },
          grip: () => f.grip(grips[i]),
          dual: bladeStyles[i] === 'dual',
          bind: hud.bind,
        });
        return res?.left ?? 0.35;
      });
      // modulate blade glow/shimmer when locked in a Saber Bind
      const bindIntensity = hud.bind?.active ? (hud.bind.intensity ?? 0.9) : 0;
      blades.forEach((b) => b.setBind?.(bindIntensity));
      offBlades.forEach((b) => b?.setBind?.(bindIntensity * 0.7));
      sound?.bindHum?.(bindIntensity);
      if (hud.bind?.active && dt > 0) {
        const bc = contact(seg(0), seg(1));
        v3.fromArray(bc.at);
        fx.bindArc?.(v3, blades[0].seg.b, blades[1].seg.b, bindIntensity);
      }
      // a strike coming at you, told on the striker's blade; your riposte's surge on yours
      const next = hud.next && !drilling ? tellLook(hud.next.kind, hud.next.left, hud.next.dur, { window: hud.player.parry.window }) : null;
      const tell = tellFlare(next, clock);
      surge = Math.max(0, surge - dt * 2.2);
      blades.forEach((b, i) => {
        const gold = hud.next && i === hud.next.by ? tell.gold : 0;
        if (hud.next && i === hud.next.by && tell.flash > 0.02) b.clash(tell.flash);
        const white = i === 0 ? surge : 0;
        b.lights.forEach((l, k) => l.color.copy(lightOf[i][k]).lerp(TELL_GOLD, Math.min(1, gold)).lerp(WHITE_HOT, Math.min(1, white * 0.7)));
      });
      fighters.forEach((f, i) => {
        const g = f.grip(grips[i], bladeStyles[i] === 'dual' ? 1 : leftWeights[i]);
        if (g) blades[i].pose(g.at, g.dir, g.palm);
        blades[i].update(dt, clock);
        if (offBlades[i]) {
          const og = f.offGrip(offGrips[i]);
          if (og) offBlades[i].pose(og.at, og.dir, og.palm);
          offBlades[i].update(dt, clock);
        }
      });
    } else {
      // during hit-stop, keep blade flicker, clash flare and lights alive while poses hold on impact
      blades.forEach((b) => b.update(0, clock));
      offBlades.forEach((b) => b?.update(0, clock));
    }

    for (const e of events) {
      const imp = impactFor(e);
      if (MEET.has(e.type)) {
        // blades met: molten plasma sparks + incandescent clash starburst + hit-stop + camera impulse
        const c = contact(seg(0), seg(1));
        gaps.push({ frame: frames, type: e.type, gap: +c.dist.toFixed(3) });
        if (gaps.length > 200) gaps.shift();
        const by = blades[e.by ?? 0];
        const hard = e.type === 'parry' ? (e.perfect ? 1.35 : 1.0) : e.type === 'block' ? 0.65 : 1.45;
        v3.fromArray(c.at);
        way.subVectors(by.seg.b, by.prev.b);
        way.lengthSq() > 1e-8 ? way.normalize().multiplyScalar(-0.65) : way.set(0, 0, 0);
        way.y += 0.65;
        const burstColor = e.type === 'guardBroken' || e.broken ? POSTURE_GOLD : WHITE_HOT;
        fx.emit(v3, way, imp.sparks, 4.8 + hard * 1.1, 0.95, 1.05);
        fx.clashFlash(v3, burstColor, imp.flareSize, e.type === 'guardBroken' ? 0.22 : 0.16);
        fx.fire(v3, burstColor, imp.flashPeak, 0.16 + 0.04 * hard);
        blades.forEach((b) => b.clash(imp.clash));
        offBlades.forEach((b) => b?.clash(imp.clash * 0.8));
        if (e.type === 'parry') {
          const attacker = e.to ?? (1 - (e.by ?? 0));
          guards[attacker]?.deflectKick?.(way, e.perfect ? 1.4 : 1.0);
          if ((e.chain ?? 1) > 1 && sound?.parryChain) sound.parryChain(e.chain);
          else sound?.parry();
          lastCallout = {
            text: e.perfect ? `PERFECT PARRY${(e.chain ?? 1) > 1 ? ` ×${e.chain}` : ''}` : `PARRY${(e.chain ?? 1) > 1 ? ` ×${e.chain}` : ''}`,
            tone: e.perfect ? 'gold' : 'cyan',
            at: clock,
          };
        } else {
          sound?.clash(hard);
          if (e.type === 'guardBroken') lastCallout = { text: 'GUARD BROKEN', tone: 'gold', at: clock };
          else if (e.type === 'block' && e.glancing) lastCallout = { text: 'DEFLECT', tone: 'cyan', at: clock };
        }
        applyImpact(imp, way);
      } else if (e.type === 'bindStart') {
        bindActive = true;
        view.frame('bind', true);
        const bc = contact(seg(0), seg(1));
        v3.fromArray(bc.at);
        fx.clashFlash(v3, WHITE_HOT, 0.56, 0.22);
        fx.fire(v3, WHITE_HOT, 24, 0.24);
        sound?.clash(2.2);
        lastCallout = { text: 'SABER LOCK', tone: 'gold', at: clock };
        feel.trauma(0.45);
      } else if (e.type === 'bindBreak') {
        bindActive = false;
        view.frame('bind', false);
        const bc = contact(seg(0), seg(1));
        v3.fromArray(bc.at);
        const won = e.winner === 0;
        fx.emit(v3, way.set(0, 0.9, 0), won ? 180 : 140, 6.2, 1.0, 1.1);
        fx.clashFlash(v3, won ? POSTURE_GOLD : WHITE_HOT, 0.62, 0.24);
        fx.fire(v3, won ? POSTURE_GOLD : WHITE_HOT, 26, 0.26);
        sound?.bindBreak?.(won);
        if (e.loser != null) guards[e.loser]?.deflectKick?.(way.set(e.loser === 0 ? -1 : 1, 0.6, 0), 1.6);
        lastCallout = { text: e.draw ? 'LOCK BROKEN' : won ? 'OVERPOWERED' : 'THROWN BACK', tone: won ? 'gold' : 'red', at: clock };
        feel.trauma(0.48);
        feel.punch(won ? -2.2 : 2.2);
      } else if ((e.type === 'hit' || e.type === 'finished') && e.by != null) {
        // a blow landed: from the blade's nearest point to the one hit, the blade's colour in the flash
        const to = fighters[e.to].root.position;
        const body = [[to.x, 0.5, to.z], [to.x, 1.5, to.z]];
        const c = contact(seg(e.by), body);
        v3.fromArray(c.at);
        way.set(v3.x - to.x, 0, v3.z - to.z);
        way.lengthSq() > 1e-8 ? way.normalize().multiplyScalar(0.85) : way.set(0, 0, 0);
        way.y += 0.6;
        const big = e.type === 'finished' || Boolean(e.heavy) || (e.dmg ?? 0) >= 18;
        fx.emit(v3, way, imp.sparks, big ? 4.4 : 3.4, 0.85, 1.25);
        color.copy(blades[e.by].lights[0].color).lerp(WHITE_HOT, 0.45);
        fx.clashFlash(v3, color, imp.flareSize, big ? 0.18 : 0.12);
        fx.fire(v3, color, imp.flashPeak, 0.22);
        blades[e.by].clash(imp.clash);
        sound?.burn();
        if (big) sound?.thud();
        applyImpact(imp, way);
      }
      const force = forceLook(e);
      if (force && e.by != null && fighters[e.to ?? 1 - e.by]) {
        // the Force: the air ripples down its way, it sounds, and the camera is dollied when it is yours
        const from = fighters[e.by].root.position;
        const to = fighters[e.to ?? 1 - e.by].root.position;
        ripples.play(force, [from.x, from.z], [to.x, to.z]);
        sound?.force(force.move, force.k);
        const mine = e.by === 0 ? 1 : 0.5;
        view.nudge({ dolly: force.dolly * mine, zoom: force.zoom * mine });
      }
      if (e.type === 'finisher') {
        view.frame('finisher', true);
        finisherOffAt = Infinity;
      } else if (e.type === 'finished' || e.type === 'interrupted') finisherOffAt = clock + (e.type === 'finished' ? 0.8 : 0.1);
      else if (e.type === 'dead') putAwayAt = Math.min(putAwayAt, clock + 1.1);
      if (MEET.has(e.type)) view.nudge({ dolly: -0.05 - 0.05 * (imp?.clash ?? 1) });
    }
    if (clock >= finisherOffAt) {
      view.frame('finisher', false);
      finisherOffAt = Infinity;
    }
    // a parry that opened your riposte: a chord, and your blade surges white
    const riposteOpen = hud.player.riposte.open;
    if (riposteOpen && !riposteWas) {
      surge = 1;
      blades[0].clash(0.9);
      sound?.riposte();
    }
    riposteWas = riposteOpen;
    // the blades lit as the bout begins, yours first, and put away once it is won
    blades.forEach((b, i) => {
      if (!lit[i] && clock >= LIGHT_AT[i] && clock < putAwayAt) {
        lit[i] = true;
        b.ignite();
        offBlades[i]?.ignite();
        sound?.ignite(i === 0 ? -0.3 : 0.3);
      }
      if (lit[i] && clock >= putAwayAt) {
        lit[i] = false;
        b.retract();
        offBlades[i]?.retract();
        sound?.retract(i === 0 ? -0.3 : 0.3);
      }
    });
    ripples.update(dt);

    // a tip through the floor scorches it, a mark every 5 cm, with a few sparks
    blades.forEach((b, i) => {
      if (!b.on) return;
      const { a, b: tip } = b.seg;
      const lo = 0.012;
      if (Math.min(a.y, tip.y) < lo && Math.max(a.y, tip.y) > lo) {
        v3.lerpVectors(a, tip, (a.y - lo) / (a.y - tip.y));
        if (v3.distanceTo(scorched[i]) > 0.05) {
          fx.burn(v3.x, v3.z, 0.085 + 0.05 * ((clock * 7.3) % 1), 1);
          scorched[i].copy(v3);
          fx.emit(v3.setY(0.02), way.set(0, 1.6, 0), 8, 2.6, 1, 0.65);
        }
      }
    });
    // two blades held on each other: they sizzle, and spit sparks
    const near = blades[0].on && blades[1].on ? contact(seg(0), seg(1)) : null;
    const held = near && near.dist < 0.035 ? 1 : 0;
    touching += (held - touching) * Math.min(1, dt * 20);
    if (held && dt > 0 && ((clock * 60) | 0) % 3 === 0) fx.emit(v3.fromArray(near.at), way.set(0, 0.6, 0), 4, 2.5, 1, 0.55);
    sound?.contact(touching);
    blades.forEach((b, i) => {
      onScreen.copy(b.seg.a).lerp(b.seg.b, 0.5).project(camera);
      sound?.blade(i, b.on, b.tipSpeed, onScreen.x);
    });
    fx.update(dt, camera);
  };

  const view = createDuelCamera({ reduced, wall: 8.1 });
  let stopped = false;
  const input = watch ? null : createDuelInput({ canvas, onStop: () => { stopped = true; onStop(); } });
  let yaw = 0;
  let ended = 0;
  let frames = 0;
  let shot = null;
  let shotOverride = null;
  const history = []; // the fight's events by the frame they came in (the last 400), for the checks' strips
  const warp = [0, 0];

  const pose = (dt) => {
    run.duel.f.forEach((f, i) => {
      const [fighter, since, motion, look] = run.poseArgs(i);
      fighters[i].pose(fighter, since, motion, dt, look);
    });
    // the lunge: an attacker drawn closer over its wind-up, so its blow arrives where the rules land it
    const [a, b] = run.duel.f;
    const dx = b.pos[0] - a.pos[0];
    const dz = b.pos[1] - a.pos[1];
    const dist = Math.hypot(dx, dz) || 1;
    const want = [lungeFor(rulesView(a), dist), lungeFor(rulesView(b), dist)];
    const room = Math.max(0, dist - BODY);
    const sum = want[0] + want[1];
    if (sum > room) want.forEach((w, i) => (want[i] = (w * room) / sum));
    warp.forEach((w, i) => (warp[i] = dt > 0 ? w + (want[i] - w) * (1 - Math.exp(-(want[i] > w ? LUNGE.in : LUNGE.out) * dt)) : w));
    fighters[0].root.position.x += (dx / dist) * warp[0];
    fighters[0].root.position.z += (dz / dist) * warp[0];
    fighters[1].root.position.x -= (dx / dist) * warp[1];
    fighters[1].root.position.z -= (dz / dist) * warp[1];
  };

  // the drill: the duelist stands, the remote circles you and fires, your blade turns its bolts
  const capsule = { a: [0, 0.35, 0], b: [0, 1.55, 0], r: 0.28 };
  const setDrill = (on) => {
    drilling = Boolean(on);
    drillYaw = run.duel.f[0].yaw;
    if (drilling) remote.start([fighters[0].root.position.x, fighters[0].root.position.z]);
    else remote.stop();
  };
  const drillStep = (dt) => {
    if (!remote.active && remote.view().bolts === 0) return;
    const me = fighters[0].root.position;
    capsule.a[0] = capsule.b[0] = me.x;
    capsule.a[2] = capsule.b[2] = me.z;
    const guarding = run.duel.f[0].state === 'block' && blades[0].on;
    const out = remote.step(dt, { me: [me.x, me.z], body: capsule, blade: guarding ? { a: blades[0].seg.a.toArray(), b: blades[0].seg.b.toArray() } : null, deflect: (at, dir) => api.deflectBolt(0, at, dir) });
    for (const e of out) {
      if (e.type === 'fire') sound?.zap(onScreen.fromArray(e.from).project(camera).x);
      else if (e.type === 'stun') {
        v3.fromArray(e.at);
        fx.emit(v3, way.set(0, 0.8, 0), 90, 3.2, 1, 1.1);
        fx.clashFlash(v3, BOLT_RED, 0.3, 0.14);
        fx.fire(v3, BOLT_RED, 10, 0.2);
        sound?.thud();
      } else if (e.type === 'hit' && e.body.id === 'you') {
        v3.fromArray(e.at);
        fx.emit(v3, way.set(0, 0.6, 0), 30, 2.4, 1, 0.7);
        sound?.sting();
        feel.trauma(0.12);
      }
    }
  };
  // in the drill you turn to face the remote, as quick as a guard can be brought round (a way of its own,
  // kept here: the rules would turn you back to the duelist standing by)
  let drillYaw = 0;
  const faceRemote = (dt) => {
    const f = run.duel.f[0];
    const [rx, , rz] = remote.rules.pos;
    const want = Math.atan2(rx - f.pos[0], rz - f.pos[1]);
    const d = Math.atan2(Math.sin(want - drillYaw), Math.cos(want - drillYaw));
    drillYaw += Math.max(-9 * dt, Math.min(9 * dt, d));
    f.yaw = drillYaw;
  };
  if (drillAtStart) setDrill(true);

  pose(0);
  draw(0, [], false);

  const api = {
    run,
    fighters,
    blades,
    offBlades,
    remote,
    drill(on = !drilling) {
      setDrill(on);
      return drilling;
    },
    // Resolve an incoming blaster bolt against fighter i's blade with full deflection spark & clash payoff
    deflectBolt(i, at, dir) {
      const f = run.duel.f[i];
      if (!f) return { kind: 'hit', perfect: false, raised: Infinity, postureBonus: 0 };
      const res = deflectDetail(f, f.time);
      if (res.kind !== 'hit') {
        v3.copy(at);
        way.copy(dir).normalize();
        const perf = res.perfect;
        fx.emit(v3, way, perf ? 95 : 55, perf ? 5.6 : 4.2, 0.75, 0.85);
        fx.clashFlash(v3, perf ? WHITE_HOT : BOLT_RED, perf ? 0.36 : 0.24, 0.13);
        fx.fire(v3, perf ? WHITE_HOT : BOLT_RED, perf ? 14 : 9, 0.15);
        blades[i]?.clash(perf ? 1.15 : 0.75);
        sound?.deflect(perf);
        if (perf) applyImpact({ hitStop: 0.045, slow: 0, slowScale: 1, trauma: 0.18, kickDeg: 0.32, fovPunch: -0.9 }, way);
      }
      return res;
    },
    step(dt, { key, stick } = {}) {
      const events = [];
      const canFinish = Boolean(hudOf(run.duel, 0).foes.find((x) => x.target)?.finisher);
      const ctl = input?.read({ key, stick, yaw, formIndex: run.duel.f[0].formIndex, canFinish });
      if (ctl?.drill && run.winner() == null) setDrill(!drilling);
      const frozen = dt > 0 && hitStopT > 1e-6;
      if (frozen) {
        hitStopT = Math.max(0, hitStopT - dt);
        draw(dt, events, true);
      } else {
        let simDt = dt;
        if (dt > 0 && slowT > 1e-6) {
          slowT = Math.max(0, slowT - dt);
          simDt = dt * slowScale;
          if (slowT <= 1e-6) slowScale = 1;
        }
        const n = simDt > 0 ? Math.max(1, Math.ceil(simDt / STEP - 1e-6)) : 0;
        for (let k = 0; k < n; k++) {
          const c = k === 0 || !ctl ? ctl : { ...ctl, light: false, heavy: false, special: false, push: false, pull: false, slow: false, hold: false, finish: false, dodge: false, form: -1 };
          events.push(...run.step(simDt / n, c, { rest: drilling }));
          if (drilling) faceRemote(simDt / n);
        }
        pose(simDt);
        draw(dt, events, false);
        drillStep(simDt);
        if (run.winner() != null || run.duel.over) ended += dt;
        for (const e of events) history.push({ frame: frames, ...e });
        if (history.length > 400) history.splice(0, history.length - 400);
        if (n) frames++;
      }

      // (framed on where the two are drawn: a lunge brings them closer than the rules have them; in the drill,
      // on you and the remote)
      const [a, b] = fighters.map((f) => [f.root.position.x, f.root.position.z]);
      const on = drilling ? [remote.rules.pos[0], remote.rules.pos[2]] : b;
      shot = view.step(a, on, dt, { turn: input?.turn(dt) ?? 0 });
      yaw = shot.yaw;
      if (shotOverride) {
        camera.position.fromArray(shotOverride.pos);
        camera.lookAt(shotOverride.look[0], shotOverride.look[1], shotOverride.look[2]);
        const f = shotOverride.fov ?? shot.fov;
        if (Math.abs(camera.fov - f) > 1e-3) {
          camera.fov = f;
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.fromArray(shot.pos);
        camera.lookAt(shot.look[0], shot.look[1], shot.look[2]);
        feel.setBaseFov(shot.fov);
        feel.update(dt, camera);
        const kOff = kick.step(dt);
        lastKick.yaw = kOff.yaw;
        lastKick.pitch = kOff.pitch;
        if (!reduced && (kOff.yaw !== 0 || kOff.pitch !== 0)) {
          camera.rotateY(T.MathUtils.degToRad(kOff.yaw));
          camera.rotateX(T.MathUtils.degToRad(kOff.pitch));
        }
        if (reduced && camera.fov !== shot.fov) {
          camera.fov = shot.fov;
          camera.updateProjectionMatrix();
        }
      }
      return { events, over: stopped || ended > AFTER };
    },
    setShot(next) {
      shotOverride = next ?? null;
    },
    hud() {
      const h = hudOf(run.duel, 0);
      const callout = lastCallout && clock - lastCallout.at < 1.15 ? lastCallout : null;
      return { ...h, callout, drill: drilling, style: bladeStyles[1], level: brain, bindActive, remote: remote.view(), clock };
    },
    setForm(idx) {
      const f = run.duel.f[0];
      if (f && Number.isInteger(idx) && idx >= 0 && idx < FORMS.length) {
        f.formIndex = idx;
        f.form = FORMS[idx];
      }
    },
    toggleDrill() {
      drilling = !drilling;
      run.rest?.(drilling);
      remote.active?.(drilling);
      return drilling;
    },
    note() {
      const [a, b] = run.duel.f;
      if (drilling) {
        const r = remote.view();
        return `Remote · returned ${r.returned} · stung ${r.stings} · ${FORMS[a.formIndex].name} · B to fight`;
      }
      return `Vader ${Math.ceil(a.hp)} · ${FORMS[a.formIndex].name} · Duelist ${Math.ceil(b.hp)}`;
    },
    stop() {
      // the blades put away as you leave
      putAwayAt = Math.min(putAwayAt, clock);
      stopped = true;
    },
    view: () => ({
      shot,
      frames,
      events: history,
      sources: fighters.map((f) => f.source()),
      offsets: fighters.map((f) => f.offset()),
      blades: blades.map((b, i) => ({
        style: b.style,
        a: b.seg.a.toArray(),
        b: b.seg.b.toArray(),
        on: b.on,
        tipSpeed: b.tipSpeed,
        hand: grips[i].at.toArray(),
        emitters: b.emitters.map((em) => ({ kind: em.kind, mouth: em.mouth.toArray(), tip: em.tip.toArray(), length: em.length })),
      })),
      sparks: fx.live(),
      gaps,
      hitStop: hitStopT,
      slow: slowT,
      kick: { ...lastKick },
      lit: [...lit],
      drill: drilling,
      remote: remote.view(),
      ripples: ripples.live(),
      camera: view.state(),
    }),
    dispose() {
      input?.dispose();
      fighters.forEach((f) => f.dispose());
      blades.forEach((b) => b.dispose());
      offBlades.forEach((b) => b?.dispose());
      fx.dispose();
      ripples.dispose();
      remote.dispose();
      // (the blades put away as the room lets the fight go: the fall of their hum outlives it)
      if (lit.some(Boolean)) sound?.retract(0);
      sound?.dispose({ tail: lit.some(Boolean) ? RETRACT.secs : 0 });
    },
  };
  return api;
}
