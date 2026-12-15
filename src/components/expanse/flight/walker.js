// The planet flight's walker, drawn: who gets out of the ship, on the
// flight's ground, and the camera over their shoulder. The walk is the
// universe's (./footing.js, on the flight's chart); this draws it.
//
// At once a stand-in, a capsule 1.8 m tall in a stock material; then the
// crew's lead figure, the one who steps out of the ship the visitor flies in
// the universe (the universe's crew face, universe/shared/crew.js, loaded
// lazily the first time anyone gets out, so the flight's chunk carries no
// figure), in the map's units scaled back to metres. The face lends each in
// their own model and the body the wardrobe has them in, plainly lit: the
// cruiser's Rick is the Meshy cast's Rick, in the flight's light and not the
// toon the map paints him in (the flight keeps to one art). Where the
// lead's model can't be had, whoever else of the crew has one walks in
// their place (the Falcon's Han for its Chewie), and only where none can is
// it a figure built in
// code. It moves as the universe moves its party (motionOf, then posed
// after it's placed, its stride's drop taken off), at the walker's place
// less the floating origin, turned the way it walks.
//
// Neither waits on its shaders as it's first seen: `warm(object)` readies an
// object's materials behind the frames (the module's: the house look put on,
// then the runtime's compile, a promise), the stand-in as it's made, hidden,
// so the frame you get out draws it; the figure as it comes, hidden, the
// stand-in walking on till it's ready.
//
// The camera: the universe's own over the shoulder (chaseView, in metres),
// eased, and never under the ground. Facing downhill with a rise behind, the
// chase camera (3.4 m back, about 2.95 m up) would be inside the hill, so
// the camera wanted, and the eased one, are lifted to GROUND_CLEAR over the
// ground under them (footing.floor), as footScene.js keeps its own over the
// planet's sphere.
//
// Out of their eyes (V, lib/viewMode): `view`'s last argument asks for the
// universe's own first person (chaseView's `first`), eased to as any view
// here is, tilted as the pointer tilts it (`rig`, lib/footCamera.js, as the
// wheel's distance behind is); the figure
// isn't drawn once the blend is past where the camera would see it.
//
// Both of the crew are out at once (the pair, lib/pair.js): the one played
// in the walker's holder, the other beside them in his own, walking where
// ./landing.js's mate has him, his figure loaded the first time he's out.
// X (./module.js) swaps which is played, the stand-in walking till theirs
// is in. The cruiser's two carry Rick's portal gun out here
// (the universe's own, gunplay.js's, held and aimed as the map's landings
// hold it): lowered as they walk, brought up for a shot (F) or a harvest
// (H), and, out of their own eyes, a second one at the bottom right of the
// view. What comes out of it is ./walkerArms.js's.
//
// How far the ship is, whether it's near and whose it is are the landing's
// (./landing.js's info, which the HUD is told): this draws, and says none.
// Where the walker is, `p`, is the landing's too (its step's `place`): handed
// in, it isn't worked out again, and which way it faces is worked out once
// a step, for the figure and the camera both.
//
//   GROUND_CLEAR → m
//   createWalker(root, { footing, load, warm }) → { kind (null until the crew face is in),
//     begin() (out of the ship: shown), update(dt, w, at, p?, yaw?), mate(dt, m, at, p?, yaw?) (the other one
//     of the crew, beside you: ./landing.js's mate), view(dt, w, at, p?, first?, rig?) → { pos, look, up }
//     (rig: lib/footCamera.js's camera, its pitch and its distance behind, where the pointer moves the view)
//     less `at`, end(), dispose(), crew() → { who, mate, armed }, swap() → the name now played | null,
//     fire(shot) → whether a shot's on its way (shot({ from, dir, flat, kind, colour, melee, reach }) as it
//     leaves: each one's own weapon, lib/arms/carry.js), harvest(),
//     muzzle(w, at, p?) → { from, dir, flat } | null }   (p: footing.at(w), worked out here when it isn't handed in)
//   noWalker() → the same, where nobody gets out (a named world, a deck of cloud): it makes,
//     readies and draws nothing, and its kind is null

import * as THREE from 'three';
import { armOf } from '../../../lib/arms/hand';
import { carried, colourOf } from '../../../lib/arms/carry';
import { createFootStrokes } from '../../universe/shared/arms';
import { local } from '../../../lib/hooks';
import { METRE, chaseView, easeView, motionOf } from '../../universe/shared/foot';
import { easeView as easeBlend, hidden } from '../../../lib/viewMode';

export const GROUND_CLEAR = 0.35;
const STAND_IN = { tall: 1.8, r: 0.3 };
const PITCH = 0.22; // rad: the camera a little over the walker, looking down on the ground ahead
const EYES_PITCH = 0.05; // rad: out of their eyes, the look all but level
const EASE = 12; // a second

// how long a weapon stays up after a shot or a harvest and how long it takes to come level (s), where it
// sits out of their own eyes (m), and a blade's cut (s). Who carries what is lib/arms/carry.js's: every
// one of a crew their own (only Rick's makes a portal: ./walkerArms.js)
const SWING = 0.32;
const AIM_HOLD = 1.1;
const RAISE = 0.24;
const HAND = { ahead: 0.36, right: 0.16, down: 0.17 };
const basis = new THREE.Matrix4();

const less = (p, at) => [p[0] - at[0], p[1] - at[1], p[2] - at[2]];

export function createWalker(root, { footing, load = () => import('../../universe/shared/crew'), warm = () => {} }) {
  const holder = new THREE.Group();
  holder.name = 'flight-walker';
  holder.visible = false;
  root.add(holder);
  // the other one of the crew, out beside you (./landing.js's mate, lib/pair.js): his own holder
  const beside = new THREE.Group();
  beside.name = 'flight-walker-mate';
  beside.visible = false;
  root.add(beside);
  let mateF = null;
  const stand = new THREE.Mesh(new THREE.CapsuleGeometry(STAND_IN.r, STAND_IN.tall - 2 * STAND_IN.r, 4, 12), new THREE.MeshStandardMaterial({ color: '#d9c9a7', roughness: 0.85 }));
  stand.name = 'flight-walker-stand-in';
  stand.position.y = STAND_IN.tall / 2;
  holder.add(stand);
  warm(holder);

  let kind = null;
  let crew = []; // who came in the ship, the one played first
  let cur = 0; // which of them is played
  const figs = new Map(); // by who: { fig, body, gp, spec } once theirs is in, 'asked' before
  let asked = false;
  let gone = false;
  let prevF = null;
  let prev = null;
  let out = false; // out of the ship
  let eyes = NaN; // the blend to their eyes (lib/viewMode's: 0 behind, 1 at them), none yet
  let face = null;
  // the gun: brought up for AIM_HOLD seconds by a shot or a harvest, the shot leaving once it's up
  let aim = 0;
  let pending = 0;
  let onShot = null;
  let hand = null; // the gun out of their own eyes: { gun, muzzle, kick }
  const cam = { pos: null, f: new THREE.Vector3(), u: new THREE.Vector3(), r: new THREE.Vector3() };
  // which way the walker faces (footing.yaw's), kept for the walker it was worked out for
  let faced = null;
  let facing = 0;
  // (`given`: the landing's, worked out with its place, so it isn't worked out twice)
  const yawOf = (w, given = null) => {
    if (given != null && w !== faced) {
      faced = w;
      facing = given;
    }
    if (w !== faced) {
      faced = w;
      facing = footing.yaw(w);
    }
    return facing;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3();
  const me = () => figs.get(crew[cur]?.id) ?? null;
  const mine = () => (typeof me() === 'object' ? me() : null);
  const kindOf = (spec) => carried(spec?.id);
  const armed = (spec) => Boolean(kindOf(spec));
  const fromBody = (spec) => Boolean(armOf(kindOf(spec))?.body);
  let swung = -Infinity; // when the one played last swung a blade (the clock below)
  let stroking = -Infinity; // till when the game's stroke has their arms (the hold on the hilt let go)
  const strokes = createFootStrokes(); // (the game's strokes for a blade, the universe's: fetched at the first swing)
  let clock = 0;

  // a figure of the crew's, in its holder (the map's units scaled to metres), hidden till its
  // shaders are ready; with the portal gun in its hand, for the two who carry one
  const placeFigure = async (spec, got) => {
    const body = new THREE.Group();
    body.name = 'flight-walker-figure';
    body.scale.setScalar(1 / METRE);
    body.add(got.model);
    body.visible = false;
    holder.add(body);
    let gp = null;
    try {
      holder.updateMatrixWorld(true);
      const kind = kindOf(spec);
      // (their own, in the hand; none for one from the body, Artoo's arc; a blade lit in its colour)
      gp = kind && !fromBody(spec) ? (face.createGunplay?.(got, kind, { unit: 1, who: spec.id }) ?? null) : null;
      if (gp && armOf(kind)?.melee) gp.gun.getObjectByName?.('sleeve')?.material.color.set(colourOf(spec.id));
    } catch {
      gp = null; // (no gun in this hand: they walk without)
    }
    const entry = { fig: got, body, gp, spec, ready: false };
    figs.set(spec.id, entry);
    await Promise.resolve(warm(body)).catch(() => {});
    entry.ready = true;
    return entry;
  };
  const other = () => {
    const e = crew.length > 1 ? figs.get(crew[(cur + 1) % crew.length]?.id) : null;
    return typeof e === 'object' ? e : null;
  };
  // the one played in the walker's holder, the other in his own beside it
  const show = () => {
    const m = mine();
    const o = other();
    for (const e of figs.values()) {
      if (typeof e !== 'object') continue;
      const home = e === o ? beside : holder;
      if (e.body.parent !== home) home.add(e.body);
      e.body.visible = (e === m || e === o) && e.ready;
    }
    stand.visible = !(m && m.ready);
  };
  // the crew face, then the lead's figure; a figure that comes after dispose is freed as it comes
  const fetchFigure = async () => {
    try {
      face = await load();
      if (gone) return;
      kind = face.parseShip(local.get(face.SHIP_KEY)) ?? 'falcon';
      const party = face.PARTY[kind] ?? [];
      let lead = party[0] ?? null;
      if (!lead) return;
      // the lead's own figure; where it can't be had, whoever else of the crew can be (the
      // Falcon's Han for its Chewie), and only then one built in code, dressed as the lead
      let got = null;
      for (const who of [lead, ...party.filter((c) => c !== lead && !c.src?.built)]) {
        const loaded = await face.loadCrewFigure(who).catch(() => null);
        if (!loaded?.model) continue;
        got = loaded;
        lead = who;
        break;
      }
      got ??= face.builtFigure({ ...lead, src: { built: lead.id } });
      if (!got?.model) return;
      if (gone) {
        got.dispose?.();
        return;
      }
      crew = [lead, ...party.filter((c) => c !== lead)];
      cur = 0;
      await placeFigure(lead, got);
      if (gone) return;
      show();
    } catch {
      // (no figure: the stand-in walks on)
    }
  };
  // the other one's, the first time they're played: their own, else one built in code
  const fetchMate = async (spec) => {
    if (figs.has(spec.id)) return;
    figs.set(spec.id, 'asked');
    try {
      const got = (await face.loadCrewFigure(spec).catch(() => null)) ?? face.builtFigure({ ...spec, src: { built: spec.id } });
      if (!got?.model || gone) {
        got?.dispose?.();
        figs.delete(spec.id);
        return;
      }
      await placeFigure(spec, got);
      if (!gone) show();
    } catch {
      figs.delete(spec.id); // (asked again at the next swap)
    }
  };
  const tall = () => crew[cur]?.tall ?? STAND_IN.tall;
  // (lifted to GROUND_CLEAR over the ground under it: never into a rise behind)
  const over = (p) => {
    p[1] = Math.max(p[1], footing.floor(p[0], p[2]) + GROUND_CLEAR);
    return p;
  };
  // the gun out of their own eyes: a second one, at the bottom right of the view, made when first wanted
  const handGun = (kind) => {
    if ((hand && hand.kind === kind) || !face?.buildGun) return hand;
    if (hand) {
      hand.gun.removeFromParent();
      for (const o of hand.owned) o.dispose?.();
      hand = null;
    }
    const owned = [];
    const gun = face.buildGun(kind, owned);
    gun.name = 'flight-walker-hand-gun';
    gun.visible = false;
    root.add(gun);
    warm(gun);
    hand = { gun, owned, kind, muzzle: gun.getObjectByName('muzzle'), kick: 0 };
    return hand;
  };
  // where a shot leaves from and along what line, in metres: the gun in the hand's, or the one out of their eyes
  const muzzleOf = (w, at, p) => {
    const m = mine();
    const f = footing.frame(w, tall(), p, yawOf(w)).f;
    const flat = Math.hypot(f[0], f[2]) || 1;
    const line = { flat: [f[0] / flat, f[2] / flat], dir: [f[0], f[1], f[2]] };
    const from = new THREE.Vector3();
    if (hand?.gun.visible) hand.muzzle.getWorldPosition(from);
    else if (m?.gp) m.gp.gun.getObjectByName('muzzle')?.getWorldPosition(from);
    // (from the body: Artoo's arc leaves from his front, a little over half his height)
    else if (fromBody(crew[cur])) from.set(holder.position.x + f[0] * 0.3, holder.position.y + tall() * 0.55, holder.position.z + f[2] * 0.3);
    else return null;
    return { ...line, from: [from.x + at[0], from.y + at[1], from.z + at[2]] };
  };

  return {
    get kind() {
      return kind;
    },
    // who's played, who else came, and whether there's a gun in their hand
    crew() {
      const who = crew[cur] ?? null;
      const mate = crew.length > 1 ? crew[(cur + 1) % crew.length] : null;
      return { who: who?.name ?? null, mate: mate?.name ?? null, armed: armed(who) && (Boolean(mine()?.gp) || fromBody(who)), weapon: kindOf(who) };
    },
    // X: play the other one (theirs loaded the first time, the stand-in walking meanwhile); the
    // landing swaps where each stands, and each figure keeps its stride's place
    swap() {
      if (!out || crew.length < 2) return null;
      cur = (cur + 1) % crew.length;
      [prevF, mateF] = [mateF, prevF];
      aim = 0;
      pending = 0;
      fetchMate(crew[cur]);
      show();
      return crew[cur].name;
    },
    // F: the gun up, and the shot as it comes level (`shot`: told { from, dir } then); false with no gun
    fire(shot) {
      if (!out || !armed(crew[cur]) || (!mine()?.gp && !fromBody(crew[cur])) || pending > 0) return false;
      onShot = shot;
      pending = hand?.gun.visible ? 0.02 : RAISE;
      aim = AIM_HOLD;
      return true;
    },
    // the gun brought up and held on the ground ahead, while it harvests
    harvest() {
      if (!out || !mine()?.gp) return false;
      aim = Math.max(aim, AIM_HOLD);
      for (const g of [mine().gp.gun, hand?.gun]) g?.userData.portalGun?.harvest(true);
      return true;
    },
    muzzle: (w, at, p = footing.at(w)) => muzzleOf(w, at, p),
    begin() {
      holder.visible = true;
      out = true;
      eyes = NaN;
      prevF = null;
      prev = null;
      if (!asked) {
        asked = true;
        fetchFigure();
      }
    },
    update(dt, w, at, p = footing.at(w), yaw = null) {
      holder.position.set(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
      // (a figure faces +z; the flight's yaw faces −sin yaw, −cos yaw)
      holder.rotation.set(0, yawOf(w, yaw) + Math.PI, 0);
      const m = mine();
      if (!m) return;
      const { fig, body, gp } = m;
      const { move, motion } = motionOf(w, prevF, dt);
      prevF = w.f;
      fig.update(dt, move, motion);
      holder.updateMatrixWorld(true);
      const f = footing.frame(w, tall(), p, yawOf(w)).f;
      const frame = { forward: forward.set(f[0], f[1], f[2]), up };
      fig.after?.(dt, motion, frame);
      // (its stride's drop, in the map's units: the figure's holder is scaled to metres)
      const drop = fig.loco?.drop ?? 0;
      body.position.y = drop > 1e-7 ? -drop / METRE : 0;
      // the gun: lowered as they walk, up for a shot or a harvest
      const was = aim;
      aim = Math.max(0, aim - dt);
      if (was > 0 && aim <= 0) for (const g of [gp?.gun, hand?.gun]) g?.userData.portalGun?.harvest(false);
      clock += dt;
      if (clock >= stroking) gp?.set(dt, { aim: aim > 0 ? 1 : 0, forward: frame.forward, up, move });
      // (a blade's cut, down and across through SWING and back to the guard)
      if (gp?.gun && armOf(kindOf(crew[cur]))?.melee) gp.gun.rotation.x = clock - swung < SWING ? -Math.sin(((clock - swung) / SWING) * Math.PI) * 1.9 : 0;
      if (pending > 0) {
        pending -= dt;
        if (pending <= 0) {
          pending = 0;
          gp?.fire();
          gp?.gun.userData.portalGun?.fire();
          if (hand) {
            hand.kick = 1;
            hand.gun.userData.portalGun?.fire();
          }
          const from = muzzleOf(w, at, p);
          const kind = kindOf(crew[cur]);
          // (the game's stroke on their upper body where their rig takes it, else the cut drawn above)
          if (armOf(kind)?.melee && !fromBody(crew[cur])) {
            const secs = strokes.swing(mine()?.fig, crew[cur]?.id);
            if (secs) stroking = clock + secs;
            else swung = clock;
          }
          if (from) onShot?.({ ...from, kind, colour: colourOf(crew[cur]?.id), melee: Boolean(armOf(kind)?.melee), reach: armOf(kind)?.range ?? null });
          onShot = null;
        }
      }
    },
    // the other one, where the landing has him (`m`, null: not out), walking as the walker does
    mate(dt, m, at, p = m ? footing.at(m) : null, yaw = m ? footing.yaw(m) : 0) {
      // (his figure asked for the first time he's out: none is loaded for a crew of one, or a walk alone)
      if (out && m && crew.length > 1 && !figs.has(crew[(cur + 1) % crew.length].id)) fetchMate(crew[(cur + 1) % crew.length]);
      const o = other();
      beside.visible = Boolean(out && m && o?.ready);
      if (!beside.visible) return;
      beside.position.set(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
      beside.rotation.set(0, yaw + Math.PI, 0);
      const { move, motion } = motionOf(m, mateF, dt);
      mateF = m.f;
      o.fig.update(dt, move, motion);
      beside.updateMatrixWorld(true);
      const f = footing.frame(m, o.spec.tall ?? STAND_IN.tall, p, yaw).f;
      o.fig.after?.(dt, motion, { forward: forward.set(f[0], f[1], f[2]), up });
      const drop = o.fig.loco?.drop ?? 0;
      o.body.position.y = drop > 1e-7 ? -drop / METRE : 0;
      // (his gun lowered as he walks)
      o.gp?.set(dt, { aim: 0, forward, up, move });
    },
    view(dt, w, at, p = footing.at(w), first = false, rig = null) {
      // (stepping out in first person there is nothing to blend from: at their eyes at once)
      eyes = easeBlend(eyes, first, dt);
      holder.visible = out && !hidden(eyes);
      // (the pointer's tilt and the wheel's distance, where the flight has a camera for them: lib/footCamera.js)
      const want = chaseView({ ...footing.frame(w, tall(), p, yawOf(w)), pitch: rig ? rig.pitch : first ? EYES_PITCH : PITCH, first, metre: 1, dist: rig && !first ? rig.dist : undefined });
      over(want.pos);
      prev = easeView(prev, want, dt, EASE);
      // (and the eased one: eased between two points over a ridge, it could dip under it)
      over(prev.pos);
      const pos = less(prev.pos, at);
      const look = less(prev.look, at);
      // out of their eyes, the gun they carry is at the bottom right of the view, its muzzle on the look's line
      const inHand = out && hidden(eyes) && armed(crew[cur]) && Boolean(mine()?.gp);
      const h = inHand ? handGun(kindOf(crew[cur])) : hand;
      if (h) {
        h.gun.visible = inHand;
        if (inHand) {
          h.kick = Math.max(0, h.kick - dt * 5);
          cam.f.set(look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]).normalize();
          cam.u.set(...prev.up).normalize();
          cam.r.crossVectors(cam.f, cam.u).normalize();
          cam.u.crossVectors(cam.r, cam.f);
          const sway = Math.sin(performance.now() / 420) * 0.004;
          h.gun.position
            .set(pos[0], pos[1], pos[2])
            .addScaledVector(cam.f, HAND.ahead - h.kick * 0.05)
            .addScaledVector(cam.r, HAND.right)
            .addScaledVector(cam.u, -HAND.down + sway + h.kick * 0.012);
          // (its +z down the look's line, its sights up: a basis of the view's right, up and forward)
          h.gun.quaternion.setFromRotationMatrix(basis.makeBasis(cam.r.clone().negate(), cam.u, cam.f));
          h.gun.rotateX(-h.kick * 0.22);
        }
      }
      return { pos, look, up: [...prev.up] };
    },
    end() {
      out = false;
      holder.visible = false;
      beside.visible = false;
      mateF = null;
      if (hand) hand.gun.visible = false;
      aim = 0;
      pending = 0;
    },
    dispose() {
      gone = true;
      holder.removeFromParent();
      beside.removeFromParent();
      stand.geometry.dispose();
      stand.material.dispose();
      for (const e of figs.values()) {
        if (typeof e !== 'object') continue;
        e.gp?.dispose?.();
        e.fig.dispose?.();
      }
      figs.clear();
      if (hand) {
        hand.gun.removeFromParent();
        for (const o of hand.owned) o.dispose?.();
        hand = null;
      }
    },
  };
}

export function noWalker() {
  const none = () => {};
  const no = () => null;
  return { kind: null, crew: () => ({ who: null, mate: null, armed: false }), swap: no, mate: none, fire: () => false, harvest: () => false, muzzle: no, begin: none, update: none, view: no, end: none, dispose: none };
}
