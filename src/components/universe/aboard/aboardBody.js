// The one you play aboard a walked ship (./falconWalk.js): the crew's lead (footFigures.js's PARTY, by the walk's
// kind: Han in the Falcon, Walt in the RV), stood where the walker stands, its clips paced to the walk as the Star
// Destroyer's decks pace theirs (places/dockScene.js), seen over its shoulder. Out of its own eyes its head (or the
// whole of a figure with no head of its own, lib/three/firstPerson.js's headParts) is moved to SHADOW_LAYER, which
// the eye does not draw and the key's shadow does, so the deck keeps the figure's whole shadow.
//
//   LEAD: the kind's lead by default; EYES: how high each one's eyes stand (m); TALL: their height aboard
//   SHADOW_LAYER
//   createAboardBody({ load }) → body
//     want(kind, parent, who) → Promise<figure | null>: the lead fetched and hung under `parent` (the build's root),
//       hidden till it is first placed; the same lead again is the one already there
//     place(walker, yaw, dt, input) → the figure stood at the walker's feet facing yaw (the walker's: 0 looks along
//       −z), its clips paced to how far it went
//     look(mode) → 'whole' | 'shadow' (out of its eyes: its head in the shadow alone) | 'none' (the camera at its
//       face: all of it in the shadow alone)
//     eye() → its eyes' height (m); who() → its id, or null
//     castOn(light) → the key's shadow camera made to see SHADOW_LAYER
//     hide(): out of the picture (sat down); dispose()
import * as THREE from 'three';
import { MAP_METRE } from '../../../data/hulls';
import { headParts } from '../../../lib/three/firstPerson';

export const LEAD = Object.freeze({ falcon: 'han', rv: 'walt' });
export const EYES = Object.freeze({ han: 1.72, chewie: 1.98, walt: 1.68, jesse: 1.62 });
// (Chewie at 2.10 m aboard, so he stands under the corridors' 2.2 m; the rest at their own)
export const TALL = Object.freeze({ chewie: 2.1, han: 1.8, walt: 1.78 });
export const SHADOW_LAYER = 1;

const UP = new THREE.Vector3(0, 1, 0);

export function createAboardBody({ load = () => import('../shared/crew') } = {}) {
  const holder = new THREE.Group();
  holder.name = 'aboard-lead';
  holder.visible = false;
  let figure = null;
  let asking = null;
  let head = [];
  let all = [];
  let mode = 'whole';
  let was = null;
  const ahead = new THREE.Vector3();

  const fetch = async (kind, who) => {
    const face = await load();
    const crew = face.PARTY[kind] ?? [];
    const pick = crew.find((c) => c.id === who) ?? crew.find((c) => c.id === LEAD[kind]) ?? crew[0];
    if (!pick) return null;
    const spec = { ...pick, tall: TALL[pick.id] ?? pick.tall };
    let got = await face.loadCrewFigure(spec).catch(() => null);
    if (!got?.model) got = face.builtFigure({ ...spec, src: { built: spec.id } });
    if (!got?.model) return null;
    got.spec = spec;
    return got;
  };

  const layer = () => {
    const shadowOnly = (o, on) => (on ? o.layers.set(SHADOW_LAYER) : o.layers.set(0));
    for (const o of all) shadowOnly(o, mode === 'none');
    if (mode !== 'none') for (const o of head) shadowOnly(o, mode === 'shadow');
  };

  const self = {
    holder,
    want(kind, parent, who = null) {
      const id = who ?? LEAD[kind] ?? null;
      if (asking && asking.kind === kind && asking.id === id) {
        if (parent && holder.parent !== parent) parent.add(holder);
        return asking.done;
      }
      if (figure) {
        figure.body.removeFromParent();
        figure.dispose?.();
        figure = null;
      }
      const mine = { kind, id, done: null };
      asking = mine;
      if (parent) parent.add(holder);
      mine.done = fetch(kind, id)
        .then((got) => {
          if (asking !== mine || !got) return void got?.dispose?.();
          const b = new THREE.Group();
          b.name = 'aboard-lead-figure';
          b.scale.setScalar(1 / MAP_METRE);
          b.add(got.model);
          holder.add(b);
          got.body = b;
          figure = got;
          head = headParts(got);
          all = [];
          got.model.traverse((o) => {
            if (o.isMesh || o.isSkinnedMesh) {
              o.castShadow = o.receiveShadow = true;
              all.push(o);
            }
          });
          // (no head of its own: out of its eyes, the whole of it in the shadow alone)
          if (!head.length) head = all;
          layer();
          return got;
        })
        .catch((e) => {
          console.warn('aboard: the lead did not come', e);
          return null;
        });
      return mine.done;
    },
    place(walker, yaw, dt, input = {}) {
      holder.visible = Boolean(figure);
      if (!figure || !walker) return;
      holder.position.set(walker.x, walker.y, walker.z);
      holder.rotation.set(0, yaw + Math.PI, 0);
      if (!(dt > 0)) return;
      const f = [-Math.sin(yaw), -Math.cos(yaw)];
      const r = [Math.cos(yaw), -Math.sin(yaw)];
      const vx = was ? (walker.x - was.x) / dt : 0;
      const vz = was ? (walker.z - was.z) / dt : 0;
      was = { x: walker.x, z: walker.z };
      const speed = vx * f[0] + vz * f[1];
      const side = vx * r[0] + vz * r[1];
      const move = Math.min(1, (Math.abs(speed) + Math.abs(side)) / 4.2);
      const motion = { speed: speed * MAP_METRE, side: side * MAP_METRE, turn: -(input.turn ?? 0) * 2.6, air: 0, hurt: 0, knock: 0.5, down: 0 };
      figure.update?.(dt, move, motion);
      holder.updateMatrixWorld(true);
      figure.after?.(dt, motion, { forward: ahead.set(f[0], 0, f[1]), up: UP });
      const drop = figure.loco?.drop ?? 0;
      figure.body.position.y = drop > 1e-7 ? -drop / MAP_METRE : 0;
    },
    look(next) {
      if (next === mode) return;
      mode = next;
      layer();
    },
    eye: () => EYES[figure?.spec?.id] ?? (figure?.spec?.tall ? figure.spec.tall * 0.93 : 1.62),
    who: () => figure?.spec?.id ?? null,
    castOn(light) {
      light?.shadow?.camera?.layers.enable(0);
      light?.shadow?.camera?.layers.enable(SHADOW_LAYER);
    },
    hide() {
      holder.visible = false;
      was = null;
    },
    dispose() {
      asking = null;
      holder.removeFromParent();
      figure?.dispose?.();
      figure = null;
    },
  };
  return self;
}
