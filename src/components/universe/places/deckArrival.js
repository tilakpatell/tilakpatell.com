// The metre-scale part of an arrival. The force field, floor, walls and pad are the
// station's existing geometry. Both flights finish with the ship on its assigned pad.
import * as THREE from 'three';

const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => (t = clamp(t), t * t * (3 - 2 * t));
const mix = (a, b, t) => a + (b - a) * t;
const RAMP = { width: 1.4, height: 1.1, run: 3.2 };

export function deckPlan(pieces, bay, { crash, speed }) {
  const pad = pieces.pad;
  const field = pieces.field.z;
  const span = field - pad.z;
  const hit = crash ? Math.max(0.9, 1.55 - 0.035 * (speed - 10)) : 4.8;
  const settle = hit + (crash ? 1.65 : 0.45);
  return { pad, field, span, hit, settle, step: settle + 0.85, end: settle + 3.9, crash, bay };
}

export function deckPose(plan, seconds, ship) {
  const { hit, pad, field, span, crash } = plan;
  const u = clamp(seconds / hit);
  const age = Math.max(0, seconds - hit);
  const slide = crash ? 1 - (1 - clamp(age / 1.65)) ** 3 : 0;
  const forward = crash ? u * (0.82 + 0.18 * u) : 1 - (1 - u) ** 1.9;
  // The low wing strikes between the field and pad. Momentum carries the
  // belly sideways for the rest of the braking distance.
  const strikeZ = pad.z + (crash ? span * 0.51 : 0);
  const width = plan.bay.box.x1 - plan.bay.box.x0;
  const strikeX = pad.x - (crash ? Math.min(width * 0.11, 4) : 0);
  const x = mix(pad.x + (crash ? 2.8 : 0), strikeX, u) + (pad.x - strikeX) * slide;
  const z = mix(field + ship.r + 0.9, strikeZ, forward) + (pad.z - strikeZ) * slide;
  const lift = crash ? (1 - u * u) * 4.6 + Math.sin(Math.PI * clamp(age / 0.42)) * 0.37 : (1 - u) ** 1.8 * 3.1;
  const pitch = crash ? -0.16 * (1 - ease(age / 0.36)) - 0.055 * Math.sin(age * 17) * Math.exp(-age * 3) : 0.045 * Math.sin(Math.PI * u);
  const roll = crash ? (0.26 * u + 0.12 * Math.sin(7 * u) * (1 - u)) * (1 - ease(age / 0.45)) + 0.055 * ease(age / 0.4) : -0.05 * Math.sin(u * Math.PI);
  const yaw = crash ? 0.09 * u - 0.42 * slide : 0;
  return { x, z, lift, pitch, roll, yaw, strikeX, strikeZ, slide };
}

// Find the hull's actual lowest vertex at contact and at rest. Only two poses
// need an exact support height; walking and the intervening frames reuse them.
function support(group, pitch, yaw, roll) {
  group.position.set(0, 0, 0);
  group.rotation.set(pitch, yaw, roll, 'YXZ');
  group.updateWorldMatrix(true, true);
  let min = Infinity;
  group.traverseVisible((o) => {
    const pos = o.isMesh && o.geometry?.getAttribute('position');
    if (!pos) return;
    const m = o.matrixWorld.elements;
    for (let i = 0; i < pos.count; i++) min = Math.min(min, m[1] * pos.getX(i) + m[5] * pos.getY(i) + m[9] * pos.getZ(i) + m[13]);
  });
  return Number.isFinite(min) ? -min : 0;
}

function debris(scene, reduced) {
  const count = reduced ? 12 : 74;
  const geometry = new THREE.BufferGeometry();
  const vertices = new Float32Array(count * 6);
  const at = new THREE.BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(vertices.length);
  for (let i = 0; i < count; i++) colors.set([3.4, 1.5, .43, 1.25, .24, .035], i * 6);
  geometry.setAttribute('position', at);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sparks = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sparks.visible = false;
  sparks.frustumCulled = false;
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(.35, 1), new THREE.MeshStandardMaterial({ color: '#271b17', metalness: .57, roughness: .48, polygonOffset: true, polygonOffsetFactor: -2 }));
  mark.rotation.x = -Math.PI / 2;
  mark.visible = false;
  scene.add(sparks, mark);
  return {
    step(age, p, size) {
      sparks.visible = age >= 0 && age < 2.05;
      if (age < 0) return;
      const x = p.x - size * .58, z = p.z;
      const startX = p.strikeX - size * .58, startZ = p.strikeZ;
      mark.visible = p.slide > 0;
      mark.position.set((x + startX) / 2, .085, (z + startZ) / 2);
      mark.rotation.z = Math.atan2(startX - x, startZ - z);
      mark.scale.y = Math.hypot(x - startX, z - startZ);
      if (!sparks.visible) return;
      for (let i = 0; i < count; i++) {
        const born = (i % 13) * .07;
        const t = Math.max(0, age - born);
        const theta = i * 2.39996, v = 1.7 + (i * 31 % 17) * .38;
        for (let j = 0; j < 2; j++) {
          const k = Math.max(0, t - j * .034), n = i * 6 + j * 3;
          const active = age >= born && t < 1;
          vertices[n] = x + (active ? Math.cos(theta) * v * k : 0);
          vertices[n + 1] = .09 + (active ? Math.abs((2.3 + i % 5) * k - 8 * k * k) * Math.exp(-2 * k) : 0);
          vertices[n + 2] = z + (active ? (3 + Math.sin(theta) * v) * k : 0);
        }
      }
      at.needsUpdate = true;
      sparks.material.opacity = 1 - ease((age - .9) / 1.1);
    },
    dispose() { for (const o of [sparks, mark]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } },
  };
}

export function createDeckArrival(inside, bay, model, ship, { crash, speed, reduced }) {
  const plan = deckPlan(inside.pieces, bay, { crash, speed });
  const hull = model.group;
  const strike = deckPose(plan, plan.hit, ship);
  const rest = deckPose(plan, plan.settle, ship);
  const hitY = support(hull, strike.pitch, strike.yaw, strike.roll);
  const restY = support(hull, rest.pitch, rest.yaw, rest.roll);
  const effects = crash ? debris(inside.root, reduced) : null;
  const hinge = new THREE.Group();
  const length = Math.hypot(RAMP.height, RAMP.run);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(RAMP.width, .08, length), new THREE.MeshStandardMaterial({ color: '#7d8890', roughness: .57, metalness: .62 }));
  deck.position.z = length / 2;
  hinge.add(deck);
  inside.root.add(hinge);
  const face = rest.yaw - Math.PI / 2;
  const outX = Math.sin(face), outZ = Math.cos(face);
  const hatchX = plan.pad.x + outX * ship.r * .76, hatchZ = plan.pad.z + outZ * ship.r * .76;
  const exit = { x: hatchX + outX * (RAMP.run + 1.2), z: hatchZ + outZ * (RAMP.run + 1.2) };
  hinge.position.set(hatchX, RAMP.height, hatchZ);
  let pos = rest, seconds = 0;
  function step(t, holder, figure) {
    seconds = t;
    pos = deckPose(plan, t, ship);
    const y = mix(hitY, restY, ease((t - plan.hit) / .45));
    hull.position.set(pos.x, y + pos.lift + .05, pos.z);
    hull.rotation.set(pos.pitch, pos.yaw, pos.roll, 'YXZ');
    effects?.step(t - plan.hit, pos, ship.r);
    hinge.visible = t >= plan.settle;
    const opened = ease((t - plan.settle) / .85);
    hinge.rotation.set(mix(-1.4, Math.atan2(RAMP.height, RAMP.run), opened), face, 0, 'YXZ');
    if (t >= plan.step) {
      const u = ease((t - plan.step) / (plan.end - plan.step));
      const walked = (RAMP.run + 1.2) * u;
      if (holder.parent !== inside.root) inside.root.add(holder);
      holder.position.set(hatchX + outX * walked, RAMP.height * (1 - clamp(walked / RAMP.run)), hatchZ + outZ * walked);
      holder.rotation.y = face;
      if (figure?.body) figure.body.position.y = 0;
    }
  }
  function placeCompanion(t, companion) {
    const start = plan.step + .86;
    if (t < start) return false;
    const u = ease((t - start) / (plan.end - start));
    const walked = (RAMP.run + .8) * u;
    const side = .16 + 1.08 * ease((walked - RAMP.run * .65) / 1.5);
    if (companion.parent !== inside.root) inside.root.add(companion);
    companion.position.set(hatchX + outX * walked + outZ * side, RAMP.height * (1 - clamp(walked / RAMP.run)), hatchZ + outZ * walked - outX * side);
    companion.rotation.y = face + .28 * u;
    return true;
  }
  return { plan, step, exit, placeCompanion,
    get flash() { const age = seconds - plan.hit; return crash && age >= 0 && !reduced ? Math.exp(-age * 5) : 0; },
    view() {
      const b = bay.box;
      const u = ease((seconds - plan.settle) / 1.7);
      const eye = [mix(b.x0 + 2.2, hatchX + outX * 6.1 + 1.9, u), mix(5.8, 3.2, u), mix(b.z0 + 2.9, hatchZ + outZ * 6.1 + 2.4, u)];
      const age = seconds - plan.hit;
      if (crash && age > 0 && !reduced) eye[1] += .23 * Math.exp(-5 * age) * Math.sin(53 * age);
      return { pos: eye, look: [mix(pos.x, hatchX + outX * 1.8, u), mix(hull.position.y + .2, 1.35, u), mix(pos.z, hatchZ + outZ * 1.8, u)], up: [0, 1, 0] };
    },
    dispose() { effects?.dispose(); hinge.removeFromParent(); deck.geometry.dispose(); deck.material.dispose(); },
  };
}
