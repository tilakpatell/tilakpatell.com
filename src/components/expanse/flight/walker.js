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
// here is, looking level, since nothing on foot tilts the look; the figure
// isn't drawn once the blend is past where the camera would see it.
//
// How far the ship is, whether it's near and whose it is are the landing's
// (./landing.js's info, which the HUD is told): this draws, and says none.
// Where the walker is, `p`, is the landing's too (its step's `place`): handed
// in, it isn't worked out again, and which way it faces is worked out once
// a step, for the figure and the camera both.
//
//   GROUND_CLEAR → m
//   createWalker(root, { footing, load, warm }) → { kind (null until the crew face is in),
//     begin() (out of the ship: shown), update(dt, w, at, p?), view(dt, w, at, p?, first?) → { pos, look, up }
//     less `at`, end(), dispose() }   (p: footing.at(w), worked out here when it isn't handed in)
//   noWalker() → the same, where nobody gets out (a named world, a deck of cloud): it makes,
//     readies and draws nothing, and its kind is null

import * as THREE from 'three';
import { local } from '../../../lib/hooks';
import { METRE, chaseView, easeView, motionOf } from '../../universe/shared/foot';
import { easeView as easeBlend, hidden } from '../../../lib/viewMode';

export const GROUND_CLEAR = 0.35;
const STAND_IN = { tall: 1.8, r: 0.3 };
const PITCH = 0.22; // rad: the camera a little over the walker, looking down on the ground ahead
const EYES_PITCH = 0.05; // rad: out of their eyes, the look all but level
const EASE = 12; // a second

const less = (p, at) => [p[0] - at[0], p[1] - at[1], p[2] - at[2]];

export function createWalker(root, { footing, load = () => import('../../universe/shared/crew'), warm = () => {} }) {
  const holder = new THREE.Group();
  holder.name = 'flight-walker';
  holder.visible = false;
  root.add(holder);
  const stand = new THREE.Mesh(new THREE.CapsuleGeometry(STAND_IN.r, STAND_IN.tall - 2 * STAND_IN.r, 4, 12), new THREE.MeshStandardMaterial({ color: '#d9c9a7', roughness: 0.85 }));
  stand.name = 'flight-walker-stand-in';
  stand.position.y = STAND_IN.tall / 2;
  holder.add(stand);
  warm(holder);

  let kind = null;
  let lead = null;
  let fig = null;
  let body = null; // the figure's holder, in the map's units scaled to metres
  let asked = false;
  let gone = false;
  let prevF = null;
  let prev = null;
  let out = false; // out of the ship
  let eyes = NaN; // the blend to their eyes (lib/viewMode's: 0 behind, 1 at them), none yet
  // which way the walker faces (footing.yaw's), kept for the walker it was worked out for
  let faced = null;
  let facing = 0;
  const yawOf = (w) => {
    if (w !== faced) {
      faced = w;
      facing = footing.yaw(w);
    }
    return facing;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3();

  // the crew face, then the lead's figure; a figure that comes after dispose is freed as it comes
  const fetchFigure = async () => {
    try {
      const face = await load();
      if (gone) return;
      kind = face.parseShip(local.get(face.SHIP_KEY)) ?? 'falcon';
      lead = face.PARTY[kind]?.[0] ?? null;
      if (!lead) return;
      // the lead's own figure; where it can't be had, whoever else of the crew can be (the
      // Falcon's Han for its Chewie), and only then one built in code, dressed as the lead
      let got = null;
      for (const who of [lead, ...face.PARTY[kind].filter((c) => c !== lead && !c.src?.built)]) {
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
      fig = got;
      body = new THREE.Group();
      body.name = 'flight-walker-figure';
      body.scale.setScalar(1 / METRE);
      body.add(fig.model);
      // (hidden till its shaders are ready: posed meanwhile, behind the stand-in)
      body.visible = false;
      holder.add(body);
      await Promise.resolve(warm(body)).catch(() => {});
      if (gone) return;
      body.visible = true;
      stand.visible = false;
    } catch {
      // (no figure: the stand-in walks on)
    }
  };
  const tall = () => lead?.tall ?? STAND_IN.tall;
  // (lifted to GROUND_CLEAR over the ground under it: never into a rise behind)
  const over = (p) => {
    p[1] = Math.max(p[1], footing.floor(p[0], p[2]) + GROUND_CLEAR);
    return p;
  };

  return {
    get kind() {
      return kind;
    },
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
    update(dt, w, at, p = footing.at(w)) {
      holder.position.set(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
      // (a figure faces +z; the flight's yaw faces −sin yaw, −cos yaw)
      holder.rotation.set(0, yawOf(w) + Math.PI, 0);
      if (!fig) return;
      const { move, motion } = motionOf(w, prevF, dt);
      prevF = w.f;
      fig.update(dt, move, motion);
      holder.updateMatrixWorld(true);
      const f = footing.frame(w, tall(), p, yawOf(w)).f;
      fig.after?.(dt, motion, { forward: forward.set(f[0], f[1], f[2]), up });
      // (its stride's drop, in the map's units: the figure's holder is scaled to metres)
      const drop = fig.loco?.drop ?? 0;
      body.position.y = drop > 1e-7 ? -drop / METRE : 0;
    },
    view(dt, w, at, p = footing.at(w), first = false) {
      // (stepping out in first person there is nothing to blend from: at their eyes at once)
      eyes = easeBlend(eyes, first, dt);
      holder.visible = out && !hidden(eyes);
      const want = chaseView({ ...footing.frame(w, tall(), p, yawOf(w)), pitch: first ? EYES_PITCH : PITCH, first, metre: 1 });
      over(want.pos);
      prev = easeView(prev, want, dt, EASE);
      // (and the eased one: eased between two points over a ridge, it could dip under it)
      over(prev.pos);
      return { pos: less(prev.pos, at), look: less(prev.look, at), up: [...prev.up] };
    },
    end() {
      out = false;
      holder.visible = false;
    },
    dispose() {
      gone = true;
      holder.removeFromParent();
      stand.geometry.dispose();
      stand.material.dispose();
      fig?.dispose?.();
      fig = null;
    },
  };
}

export function noWalker() {
  const none = () => {};
  return { kind: null, begin: none, update: none, view: () => null, end: none, dispose: none };
}
