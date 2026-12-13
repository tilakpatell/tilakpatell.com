// Recovery tugs haul engine sections out of wreckage. Station tenders fly a
// circuit around a navigation buoy with their alignment light trained on it.
import * as THREE from 'three';
import { fadeIn } from '../arrive';
import { EVENT } from '../words';
import { planWork, SHIFT, WORK, workPose } from './worksites';

// Section through a salvaged engine's bell and flanges, or a transponder
// with a tapered antenna, a broad equatorial band and a counterweight.
const SECTION = {
  salvage: [[1.4, -4.1], [2.6, -4.5], [3, -4.1], [2.4, -1.4], [2.4, 0.7], [3.4, 1], [3.4, 1.8], [2.2, 2.1], [1.8, 3.3], [0, 3.3]],
  calibration: [[0, -5], [1.1, -4], [1.4, -1.6], [3.2, -0.7], [3.2, 0.7], [1.1, 1.8], [0.5, 5.2], [0, 6]],
};

function makeRig(kind, hull, fleet) {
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
  const target = new THREE.Mesh(
    new THREE.LatheGeometry(SECTION[kind].map(([r, y]) => new THREE.Vector2(r, y)), 16),
    new THREE.MeshStandardMaterial({ color: towing ? 0x8f7768 : 0x738f9c, metalness: 0.45, roughness: 0.52, emissive: colour, emissiveIntensity: 0.18, transparent: true }),
  );
  target.name = towing ? 'recovered-engine' : 'navigation-buoy';
  const lamp = new THREE.Mesh(new THREE.TorusGeometry(towing ? 3.43 : 3.28, 0.25, 8, 20), new THREE.MeshBasicMaterial({ color: colour, transparent: true, toneMapped: false }));
  lamp.rotation.x = Math.PI / 2;
  lamp.position.y = towing ? 1.4 : 0;
  target.add(lamp);

  const link = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), new THREE.MeshBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  link.name = towing ? 'tow-line' : 'alignment-beam';
  group.add(craft.group, target, link);
  const fades = [...copies.entries()].map(([original, copy]) => [copy, original.opacity]);
  fades.push([target.material, 1], [lamp.material, 1], [link.material, towing ? 0.65 : 0.4]);
  return { group, craft, target, link, hull, fades, dispose() {
    group.removeFromParent();
    for (const item of [target, lamp, link]) { item.geometry.dispose(); item.material.dispose(); }
    for (const mat of copies.values()) mat.dispose();
    craft.dispose();
  } };
}

export function createWorkPlay({ group, fleet, prepare, spaceT = () => 0, reduced = false, note = () => {} }) {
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
        rig = makeRig(kind, hull, fleet);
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
