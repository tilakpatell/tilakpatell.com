// Both renderers fly the same cruiser. The model supplies the physical
// shell and fittings. The game supplies the animated crew, wheel, lever,
// instruments and glass. Keep the small procedural shell for a failed load
// or a previous version of the model still in a visitor's cache.

import * as THREE from 'three';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { WHEEL, cruiserDetail } from './cruiserDetail';

const URL = '/games/meshy/cruiser.glb';

// Match the car's seat centres, cushion height and backrest depth to the
// existing seated cast and hand rig. The model faces +Z, the pilot looks -Z.
const FIT = [0.49, 0.6, 0.825];
const ORIGIN = [0, -0.075, 0.2];
const TOP = 0.925;

export function flightDeck(gltf, Standard) {
  let cabin = false;
  gltf?.scene?.traverse((o) => {
    if (o.isMesh && o.name.startsWith('Cabin_')) cabin = true;
  });
  if (!cabin) return null;
  const group = new THREE.Group();
  group.name = 'cruiser-flight-deck';
  group.scale.set(...FIT);
  group.position.set(...ORIGIN);
  group.rotation.y = Math.PI;

  // Keep the GLB's UVs and PBR maps. Only the copy is fitted to the seat.
  const model = cloneScene(gltf);
  const own = new Map();
  const finish = (m) => {
    if (own.has(m)) return own.get(m);
    const tuned = new Standard({
      name: m.name, color: m.color, map: m.map, vertexColors: m.vertexColors, side: m.side,
      roughness: m.roughness, roughnessMap: m.roughnessMap, metalness: m.metalness, metalnessMap: m.metalnessMap,
      normalMap: m.normalMap, normalScale: m.normalScale, aoMap: m.aoMap, aoMapIntensity: m.aoMapIntensity,
      emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    });
    own.set(m, tuned);
    m.dispose();
    return tuned;
  };
  const replaced = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (/^(Bubble|Yoke_|Shifter_)/.test(o.name)) {
      replaced.push(o);
      return;
    }
    o.material = Array.isArray(o.material) ? o.material.map(finish) : finish(o.material);
    o.userData.noInk = true;
  });
  for (const mesh of replaced) mesh.removeFromParent();
  group.add(model);
  return group;
}

export async function loadDeck(Standard) {
  return flightDeck(await loadGLTF(URL), Standard);
}

export function fitDome(dome, deck) {
  if (deck) {
    dome.scale.copy(deck.scale).multiplyScalar(2.08);
    dome.position.copy(deck.position);
    dome.position.y += 1.65 * deck.scale.y;
  } else {
    dome.scale.set(1.04, 0.95, 1.2);
    dome.position.set(0, 0.95, 0.12);
  }
}

function fallback({ ship, M, cel, disposers, kit, EYE }) {
  const { tubeAlong, glowSprite, roundedBox } = kit;
  // the hood: the top front of the saucer, running away and down from the
  // rim of the cabin (you sit above it, so its ink line draws round it)
  const HOOD = { y: 0.6, rx: 2.4, ry: 0.42, rz: 2.8 };
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 36, Math.PI * 1.04, Math.PI * 0.92, 0.5, 1.25), M.hull);
  hood.scale.set(HOOD.rx, HOOD.ry, HOOD.rz);
  hood.position.set(0, HOOD.y, 0.12);
  ship.add(hood);
  // its two orange stripes, laid on it
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(1.006, 6, 30, Math.PI * 1.5 + sx * 0.13 - 0.04, 0.08, 0.5, 1.0), M.stripe);
    stripe.scale.copy(hood.scale);
    stripe.position.copy(hood.position);
    ship.add(stripe);
  }
  // the rim round the cabin, where the dome sits
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.065, 12, 72), M.hullDark);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1.16, 1.24, 1);
  rim.position.set(0, 0.97, 0.12);
  ship.add(rim);
  // the inside of the tub, and its floor
  const tubIn = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 0.95, 0.97, 48, 1, true), cel(0x7c858c, { side: THREE.BackSide }));
  disposers.push(tubIn.material);
  tubIn.scale.set(1, 1, 1.07);
  tubIn.position.set(0, 0.485, 0.12);
  tubIn.userData.noInk = true;
  ship.add(tubIn);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), M.black);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(1, 1.1, 1);
  floor.position.set(0, 0.02, 0.12);
  floor.userData.noInk = true;
  ship.add(floor);

  // the headlights, up on their stalks at the front of the hood
  const onHood = (x, t) => {
    // a point on the hood at height angle t (0 top, π/2 the widest), x across
    const rr = Math.sin(t);
    const zz = -Math.sqrt(Math.max(0, rr * rr - (x / HOOD.rx) ** 2)) * HOOD.rz + 0.12;
    return new THREE.Vector3(x, HOOD.y + HOOD.ry * Math.cos(t), zz);
  };
  for (const sx of [-1, 1]) {
    const base = onHood(sx * 0.95, 1.3);
    const stalk = new THREE.Mesh(
      tubeAlong(
        [
          [base.x, base.y - 0.05, base.z + 0.05],
          [base.x, base.y + 0.16, base.z - 0.02],
          [base.x, base.y + 0.26, base.z - 0.16],
        ],
        0.04,
        { segs: 10, radial: 8 },
      ),
      M.hullDark,
    );
    ship.add(stalk);
    const lampCan = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 20), M.hull);
    lampCan.rotation.x = Math.PI / 2;
    lampCan.position.set(base.x, base.y + 0.28, base.z - 0.26);
    ship.add(lampCan);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), M.lamp);
    lens.position.set(base.x, base.y + 0.28, base.z - 0.372);
    lens.rotation.y = Math.PI;
    lens.userData.noInk = true;
    ship.add(lens);
    const beam = glowSprite('#fff2b0', 1.1, 0.4);
    beam.position.set(base.x, base.y + 0.28, base.z - 0.5);
    ship.add(beam);
  }

  // ── the dash: a curved panel round the front of the cabin, facing you ──
  const DASH = { r: 0.98, y: 0.76, h: 0.3, z: 0.12 };
  const dash = new THREE.Mesh(new THREE.CylinderGeometry(DASH.r, DASH.r * 1.04, DASH.h, 48, 1, true, Math.PI * 0.64, Math.PI * 0.72), cel(0x6b737a, { side: THREE.BackSide }));
  disposers.push(dash.material);
  dash.position.set(0, DASH.y, DASH.z);
  dash.userData.noInk = true;
  ship.add(dash);
  const dashTop = new THREE.Mesh(new THREE.RingGeometry(0.74, DASH.r + 0.02, 48, 1, Math.PI * 1.14, Math.PI * 0.72), M.dashTop);
  dashTop.rotation.x = -Math.PI / 2;
  dashTop.position.set(0, DASH.y + DASH.h / 2 + 0.005, DASH.z);
  dashTop.userData.noInk = true;
  ship.add(dashTop);
  const dashLip = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.022, 8, 48, Math.PI * 0.72), M.black);
  dashLip.rotation.set(Math.PI / 2, 0, Math.PI * 1.14);
  dashLip.position.set(0, DASH.y + DASH.h / 2 + 0.01, DASH.z);
  ship.add(dashLip);
  // big knobs and buttons, in flat colours: `a` runs round from straight ahead
  const onDash = (a, y, inset = 0) => new THREE.Vector3(Math.sin(a) * (DASH.r - inset), y, DASH.z - Math.cos(a) * (DASH.r - inset));
  // turned to face the middle of the cabin
  const facing = (obj, y) => obj.lookAt(0, y, DASH.z);
  const knob = (mat, a, y, rad) => {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.12, 0.05, 20), mat);
    k.position.copy(onDash(a, y, 0.02));
    facing(k, y);
    k.rotateX(Math.PI / 2);
    ship.add(k);
    return k;
  };
  knob(M.red, 0.2, 0.79, 0.04);
  knob(M.yellow, 0.33, 0.8, 0.03);
  knob(M.blue, 0.45, 0.79, 0.034);
  knob(M.chrome, -0.62, 0.79, 0.03);
  knob(M.red, -0.72, 0.8, 0.022);
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.026, 0.02), [M.red, M.yellow, M.blue][i % 3]);
    const a = 0.16 + i * 0.055;
    b.position.copy(onDash(a, 0.69, 0.01));
    facing(b, 0.69);
    ship.add(b);
  }
  // the seats
  const seat = (x) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(roundedBox(0.5, 0.14, 0.5, 0.05), M.seat);
    base.position.set(0, 0.42, 0.42);
    const back = new THREE.Mesh(roundedBox(0.5, 0.62, 0.13, 0.05), M.seat);
    back.position.set(0, 0.78, 0.72);
    back.rotation.x = -0.18;
    const stitch = new THREE.Mesh(roundedBox(0.36, 0.42, 0.02, 0.01), M.seatDark);
    stitch.position.set(0, 0.8, 0.645);
    stitch.rotation.x = -0.18;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.36, 10), M.black);
    post.position.set(0, 0.18, 0.45);
    g.add(base, back, stitch, post);
    g.position.x = x;
    return g;
  };
  ship.add(seat(0.36), seat(EYE[0]));

  return { dash: { DASH, onDash }, hood: { HOOD, onHood } };
}

export function cruiserDeck({ ship, deck, cel, Standard, basic, ink, kit, EYE, rich, r, disposers }) {
  const { tubeAlong, screen } = kit;
  const finish = deck ? (color, extra = {}) => new Standard({ color, roughness: 0.49, metalness: 0.2, ...extra }) : cel;
  const M = {
    hullDark: finish(deck ? 0x767e81 : 0x939ca3, deck ? { metalness: 0.7, roughness: 0.36 } : {}),
    dash: finish(deck ? 0x28383a : 0x6b737a),
    black: finish(deck ? 0x181c20 : 0x2b2b33),
    chrome: finish(0xdfe5e8, deck ? { metalness: 0.68, roughness: 0.34 } : {}),
    red: finish(0xe0453a),
    can: finish(0xd9d4c6),
    wire: [finish(0xe0453a), finish(0x3f8fd8), finish(0xf2d14a), finish(0x3a3a3a)],
  };
  if (!deck) Object.assign(M, {
    hull: cel(0xbcc4c9),
    stripe: cel(0xf0a238),
    dashTop: cel(0x585f66),
    seat: cel(0x9a6440),
    seatDark: cel(0x6e4429),
    yellow: cel(0xf2d14a),
    blue: cel(0x4a8fe0),
    lamp: cel(0xfff3b0, { emissive: new THREE.Color(0xfff0a0), emissiveIntensity: 1.4 }),
  });
  disposers.push(...Object.values(M).flat());
  if (deck) ship.add(deck);
  const fittings = deck ? { dash: { top: TOP } } : fallback({ ship, M, cel, disposers, kit, EYE });

  // Rick's screen: squiggles, a sine, a counter
  const scr = screen(
    0.2,
    deck ? 0.072 : 0.12,
    (g, w, h, t) => {
      g.fillStyle = '#0c2a14';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8cff6a';
      g.lineWidth = 3;
      g.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const y = h * 0.5 + Math.sin(x * 0.07 + t * 5) * h * 0.18 + Math.sin(x * 0.19 - t * 9) * h * 0.06;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = '#8cff6a';
      g.font = `bold ${Math.round(h * 0.2)}px monospace`;
      g.fillText(`C-137 ${(Math.floor(t * 13) % 1000).toString().padStart(3, '0')}`, 8, h * 0.24);
      g.strokeStyle = '#1b1424';
      g.lineWidth = 6;
      g.strokeRect(0, 0, w, h);
    },
    { px: 192, fps: 15, glow: 1.2 },
  );
  if (deck) {
    // The live counter covers the static radio dial in the model.
    scr.mesh.position.set(-0.008, 0.794, -0.537);
    scr.mesh.rotation.x = -0.294;
  } else {
    scr.mesh.position.copy(fittings.dash.onDash(-0.1, 0.78, 0.012));
    scr.mesh.lookAt(0, 0.78, fittings.dash.DASH.z);
  }
  ship.add(scr.mesh);
  // a can in the holder, and a hank of wires hanging under the dash
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16), M.can);
  can.position.set(0.16, deck ? TOP + 0.06 : 0.97, deck ? -0.95 : -0.6);
  ship.add(can);
  const canBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.05, 16), M.red);
  canBand.position.set(0.16, deck ? TOP + 0.06 : 0.97, deck ? -0.95 : -0.6);
  ship.add(canBand);
  for (let i = 0; i < 4; i++) {
    const x = -0.05 + i * 0.05;
    const w = new THREE.Mesh(
      tubeAlong(
        [
          [x + 0.2, 0.62, -0.78],
          [x + 0.2 + (r() - 0.5) * 0.1, 0.42, -0.66],
          [x + 0.2 + (r() - 0.5) * 0.15, 0.36, -0.52],
          [x + 0.2 + (r() - 0.5) * 0.1, 0.46, -0.4],
        ],
        0.006,
        { segs: 16, radial: 6 },
      ),
      M.wire[i],
    );
    ship.add(w);
  }

  // the wheel, before you: click it to go
  const wheel = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 16, 48), M.black);
  wheel.add(ring);
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.016), M.hullDark);
    sp.position.x = 0.075;
    const arm = new THREE.Group();
    arm.rotation.z = Math.PI / 2 + (i * Math.PI * 2) / 3;
    arm.add(sp);
    wheel.add(arm);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.04, 16), M.red);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  wheel.scale.setScalar(0.8);
  // (pulled back along its column as the nose comes up: WHEEL_AT, COLUMN)
  const WHEEL_AT = new THREE.Vector3(EYE[0], WHEEL.y, WHEEL.z);
  const COLUMN = new THREE.Vector3(0, Math.sin(WHEEL.lean), Math.cos(WHEEL.lean));
  wheel.position.copy(WHEEL_AT);
  wheel.rotation.x = -WHEEL.lean;
  ship.add(wheel);
  // (from behind the hub down into the dash, along the way the wheel faces)
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, WHEEL.column, 16), M.hullDark);
  column.position.copy(WHEEL_AT).addScaledVector(COLUMN, -(0.02 + WHEEL.column / 2));
  column.rotation.x = -WHEEL.lean - Math.PI / 2;
  ship.add(column);


  const detail = cruiserDetail({ ship, M, cel: finish, basic, kit, ink, ...fittings, wheel, rich });
  disposers.push(...detail.materials);
  return { wheel, WHEEL_AT, COLUMN, scr, detail };
}
