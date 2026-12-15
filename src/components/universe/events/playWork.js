// Recovery tugs haul engine sections out of wreckage. Station tenders fly a
// circuit around a navigation buoy with their alignment light trained on it.
import * as THREE from 'three';
import { fadeIn } from '../arrive';
import { EVENT } from '../words';
import { planWork, SHIFT, WORK, workPose } from './worksites';
import { GRIME } from '../../../lib/three/hull/materials';
import { detailLevel } from '../../../lib/detail';
import { kitProp } from '../things/kitProps';

// (the detail level, where there is a device to ask: a test in Node has none)
const safeLevel = () => {
  try {
    return detailLevel();
  } catch {
    return 'mid';
  }
};

// Section through a salvaged engine's bell and flanges, or a transponder
// with a tapered antenna, a broad equatorial band and a counterweight.
function makeRig(kind, hull, fleet, level) {
  const group = new THREE.Group();
  group.name = 'worksite-' + kind;
  const craft = fleet.make(hull);
  craft.group.scale.setScalar((kind === 'salvage' ? 16 : 12) * craft.fit);

  // A fleet clone can share materials with flight traffic. Only this crew
  // should fade when its event is retired.
  const copies = new Map();
  const own = (m) => {
    if (!copies.has(m)) {
      const copy = m.clone();
      copy.transparent = true;
      copies.set(m, copy);
    }
    return copies.get(m);
  };
  craft.group.traverse((mesh) => {
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
  });

  const towing = kind === 'salvage';
  const colour = towing ? 0xffae60 : 0x69dbff;
  // what the job is about, built from the hull's kit (things/kitProps.js): an engine block towed, or a buoy
  // being set; lit by the star and its own lamps, nothing glowing that does not give light
  const kit = kitProp(towing ? 'engine' : 'buoy', { level, fade: true, grime: towing ? GRIME.wreck : GRIME.thing });
  const target = kit.group;
  target.name = towing ? 'recovered-engine' : 'navigation-buoy';

  const link = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  link.name = towing ? 'tow-line' : 'alignment-beam';
  group.add(craft.group, target, link);
  const fades = [...copies.entries()].map(([original, copy]) => [copy, original.opacity]);
  for (const m of kit.materials) fades.push([m, 1]);
  fades.push([link.material, towing ? 0.65 : 0.4]);
  return { group, craft, target, link, hull, fades, dispose() {
    group.removeFromParent();
    kit.dispose();
    link.geometry.dispose();
    link.material.dispose();
    for (const mat of copies.values()) mat.dispose();
    craft.dispose();
  } };
}

export function createWorkPlay({ group, fleet, prepare, spaceT = () => 0, reduced = false, note = () => {}, level = null }) {
  const rigs = new Map();
  const none = [];
  const pose = { craft: [], target: [] };
  const along = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let job = null;
  let serial = 0;
  const end = () => {
    if (job) job.rig.group.removeFromParent();
    job = null;
  };
  const draw = (ship) => {
    const { rig, plan, age } = job;
    const time = reduced ? SHIFT / 2 - plan.offset : spaceT();
    workPose(plan, time, pose);
    const lit = fadeIn(job.readyAge, 5) * fadeIn(SHIFT - age, 7) * pose.light;
    rig.group.visible = lit > 0;
    job.solid = lit > 0.65;
    for (const [material, opacity] of rig.fades) material.opacity = opacity * lit;
    rig.craft.group.position.fromArray(pose.craft);
    rig.craft.group.rotation.y = pose.heading;
    rig.craft.update(time);
    rig.target.position.fromArray(pose.target);
    if (plan.kind === 'salvage') rig.target.rotation.set(0.65, plan.bearing, 0.22);
    const d = along.subVectors(rig.target.position, rig.craft.group.position).length();
    rig.link.position.copy(rig.craft.group.position).addScaledVector(along, 0.5);
    rig.link.quaternion.setFromUnitVectors(up, along.normalize());
    const width = plan.kind === 'salvage' ? 0.24 : 0.35;
    rig.link.scale.set(width, d, width);
    if (!job.seen && ship && lit > 0.65 && Math.hypot(ship.x - pose.craft[0], (ship.y ?? 0) - pose.craft[1], ship.z - pose.craft[2]) < 160) {
      job.seen = true;
      note(EVENT[plan.kind]);
    }
  };

  return {
    kinds: Object.keys(WORK),
    start(kind, ship, ctx) {
      if (job || !WORK[kind] || !ship) return false;
      const plan = planWork(kind, ship, ctx.zones, ctx.solids);
      const hull = ctx.side?.civil?.[0];
      if (!plan || !hull || !fleet.has(hull)) return false;
      // A pilot already beside this spot would see the whole operation appear.
      // Leave it empty this pass. The director can pick another encounter.
      workPose(plan, reduced ? SHIFT / 2 - plan.offset : spaceT(), pose);
      const close = (p) => Math.hypot(ship.x - p[0], (ship.y ?? 0) - p[1], ship.z - p[2]) < 180;
      if (!ctx.force && (close(pose.craft) || close(pose.target))) return false;
      let rig = rigs.get(kind);
      if (rig?.hull !== hull) {
        rig?.dispose();
        rig = makeRig(kind, hull, fleet, level ?? safeLevel());
        rigs.set(kind, rig);
        const warming = prepare?.(rig.group);
        rig.ready = !warming;
        if (warming) {
          const show = () => { rig.ready = true; };
          warming.then(show, show);
        }
      }
      rig.group.visible = false;
      group.add(rig.group);
      const id = `${kind}:${++serial}`;
      // The collision step reads the same positions as the visible hull and load.
      const body = (name, at, r) => ({ id: `${id}:${name}`, at, r, reach: r, ship: true });
      const solids = [body('ship', pose.craft, kind === 'salvage' ? 5 : 3.6), body('equipment', pose.target, 3.3)];
      job = { id, solids, solid: false, from: [ship.x, ship.y ?? 0, ship.z], plan, rig, age: 0, readyAge: 0, seen: false };
      draw(null);
      return true;
    },
    update(dt, _t, ship) {
      if (!job) return false;
      job.age += dt;
      if (job.age >= SHIFT) { end(); return false; }
      if (job.rig.ready && !job.rig.craft.group.children[0]?.userData.preparing) job.readyAge += dt;
      draw(ship);
      return true;
    },
    running: () => job ? [{ id: job.id, kind: job.plan.kind, name: EVENT.name[job.plan.kind], big: false, from: job.from, at: job.plan.at }] : [],
    get solids() { return job?.solid ? job.solids : none; },
    get busy() { return false; },
    get count() { return job ? 1 : 0; },
    drop(id) { if (job?.id === id) end(); },
    clear: end,
    dispose() { end(); for (const rig of rigs.values()) rig.dispose(); rigs.clear(); },
  };
}
