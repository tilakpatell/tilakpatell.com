// The museum's furniture: for every exhibit a plinth turned in veined
// marble with brass at its foot and its neck, a square cap with velvet let
// into it, a glass case in a brass frame with a lamp in its lid, and in
// front a brass lectern carrying its plaque. Thirteen of everything, so each
// part is one instanced mesh and the plaques are one sheet: a dozen draw
// calls for what was ten apiece.
//
// The lamps: the light is painted on every tier (a pool on the velvet, a
// pool on the floor, a shadow where the plinth meets the slabs). On the high
// tier four real lamps go to the four cases nearest the eye (./island.js's
// `nearestLamps`), each dimming out before it moves and coming up where it
// lands: every lit pixel on the island paid for thirteen when each lid had
// its own. On the middle tier one real lamp goes to whichever case is being
// looked at (`attend`).
//
// build({ exhibits, mats, renderer, beam }) → { group, groups, pickables,
//   poses, top(i), attend(i), setHover(i), update(dt, t), ready, dispose }
// (`groups[i]`: exhibit i's own frame, at its spot and facing its way: its
// prop goes in it; `top(i)`: the height its prop stands at)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { budget } from '../../lib/device';
import { exhibitSpot, nearestLamps, underFloor } from './island';
import { discTexture, plaqueSheet } from './textures';
import { anisoFor } from './filtering';
import { lathe as turned } from './props/kit';

export const PH = 1.15; // a plinth's height, to scale: its velvet's top
const CW = 1.5; // the case, across
const CH = 1.3; // and tall
const PLAQUE = { w: 1.7, h: 0.85, tilt: -0.55, y: 1.05 };
const LAMP = 0xffd9a8;

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
// four bars round a square of side `side` at height y
const frame = (side, h, t, y) => [
  box(side + t, h, t, 0, y, side / 2),
  box(side + t, h, t, 0, y, -side / 2),
  box(t, h, side - t, side / 2, y, 0),
  box(t, h, side - t, -side / 2, y, 0),
];
const lathe = (pts, seg) => turned(pts, seg).toNonIndexed();
const torus = (r, tube, y, seg = 40) => new THREE.TorusGeometry(r, tube, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0).toNonIndexed();
const rounded = (w, h, d, r, y) => new RoundedBoxGeometry(w, h, d, 2, r).translate(0, y, 0).toNonIndexed();

// the plinth: a foot, a hollow, a shaft drawn in a little toward its neck, and a flare under the cap
const plinth = () => [
  lathe([[0, 0], [0.99, 0], [1.0, 0.02], [1.0, 0.1], [0.97, 0.13], [0.9, 0.13], [0.9, 0.18], [0.85, 0.21], [0.79, 0.27], [0.76, 0.36], [0.745, 0.42], [0.705, 0.86], [0.72, 0.88], [0.72, 0.92], [0.7, 0.93], [0.74, 0.96], [0.84, 1.0], [0.93, 1.03], [0.93, 1.04]], 36),
  rounded(1.66, 0.11, 1.66, 0.025, 1.09),
];
// its brass, and the case's: a torus at the foot, a band at the neck, a
// fillet round the cap, the case's rails and posts, its lid and the knob on it
const metalwork = () => [
  torus(0.9, 0.035, 0.155, 48),
  torus(0.716, 0.017, 0.9, 40),
  ...frame(1.67, 0.022, 0.012, 1.09),
  ...frame(CW, 0.05, 0.036, PH + 0.025),
  ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => box(0.026, CH, 0.026, (x * CW) / 2, PH + CH / 2, (z * CW) / 2)),
  rounded(CW + 0.05, 0.06, CW + 0.05, 0.012, PH + CH + 0.03),
  rounded(CW - 0.3, 0.03, CW - 0.3, 0.01, PH + CH + 0.075),
  lathe([[0, 0.17], [0.03, 0.165], [0.05, 0.13], [0.03, 0.1], [0.022, 0.07], [0.06, 0.05], [0.09, 0.0]], 12).translate(0, PH + CH + 0.09, 0),
];
// four panes (no lid, no floor: the lamp and the velvet are there)
const panes = () => {
  const out = [];
  for (let k = 0; k < 4; k++) out.push(new THREE.PlaneGeometry(CW - 0.03, CH).translate(0, PH + CH / 2, (CW - 0.03) / 2).rotateY((k * Math.PI) / 2).toNonIndexed());
  return out;
};
// the lectern: a stepped foot, a post with a knop, and a tray tilted to the reader with a raised edge
const lectern = () => {
  const tray = [new RoundedBoxGeometry(PLAQUE.w + 0.2, PLAQUE.h + 0.16, 0.05, 2, 0.02).toNonIndexed(), ...[[0, 1], [0, -1]].map(([, s]) => box(PLAQUE.w + 0.12, 0.03, 0.03, 0, (s * (PLAQUE.h + 0.07)) / 2, 0.035)), ...[-1, 1].map((s) => box(0.03, PLAQUE.h + 0.04, 0.03, (s * (PLAQUE.w + 0.09)) / 2, 0, 0.035))];
  for (const g of tray) g.rotateX(PLAQUE.tilt).translate(0, PLAQUE.y, 0);
  return [
    lathe([[0, 0.07], [0.1, 0.07], [0.13, 0.05], [0.2, 0.04], [0.25, 0.02], [0.26, 0]], 20),
    new THREE.CylinderGeometry(0.028, 0.04, 0.95, 10).translate(0, 0.52, -0.12).toNonIndexed(),
    new THREE.SphereGeometry(0.058, 12, 8).scale(1, 0.7, 1).translate(0, 0.5, -0.12).toNonIndexed(),
    // (the post leans to the tray's back through a short neck)
    box(0.07, 0.07, 0.2, 0, 0.99, -0.05),
    ...tray,
  ];
};

export function build({ exhibits, mats, renderer, beam }) {
  const B = budget();
  const group = new THREE.Group();
  const made = [];
  const keep = (x) => (made.push(x), x);
  const merged = (parts) => {
    const g = keep(mergeGeometries(parts));
    parts.forEach((p) => p.dispose());
    return g;
  };
  const n = exhibits.length;
  const spots = exhibits.map((_, i) => exhibitSpot(i, n));
  const groups = [];
  const pickables = [];
  const poses = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const frameOf = (i, s = spots[i].s) => m4.compose(new THREE.Vector3(spots[i].x, 0, spots[i].z), q.setFromAxisAngle(up, spots[i].yaw), new THREE.Vector3(s, s, s));
  // how far out an exhibit's lectern stands (./island.js's plan knows the same)
  const lecternOut = (s) => 1.15 * s + 0.9;

  // one mesh of each part, an instance to an exhibit
  const each = (geo, mat, { scaled = true, out = false, shadow = true } = {}) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      frameOf(i, scaled ? spots[i].s : 1);
      if (out) m4.multiply(new THREE.Matrix4().makeTranslation(0, 0, lecternOut(spots[i].s)));
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  each(merged(plinth()), mats.marble);
  each(merged(metalwork()), mats.brass);
  // (the lecterns' brass is brushed, and takes little of the room the scene
  // is lit by: a tray tilted up at its lamps threw them back hot enough to
  // bloom over the plaque it carries)
  const brushed = mats.own(keep(mats.brass.clone()));
  Object.assign(brushed, { roughness: 0.66, envMapIntensity: 0.12 });
  each(merged(lectern()), brushed, { scaled: false, out: true });
  each(keep(new RoundedBoxGeometry(1.44, 0.03, 1.44, 2, 0.012).translate(0, PH - 0.012, 0)), mats.velvet, { shadow: false });
  const glass = each(merged(panes()), mats.glass, { shadow: false });
  glass.receiveShadow = false;
  glass.renderOrder = 3;

  // the lamp in each lid, seen: a disc of light looking down
  const disc = keep(discTexture());
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(LAMP).multiplyScalar(1.5), map: disc, transparent: true, depthWrite: false, toneMapped: false }));
  const lamps = each(keep(new THREE.CircleGeometry(0.3, 24).rotateX(Math.PI / 2).translate(0, PH + CH - 0.004, 0)), lampMat, { shadow: false });
  lamps.receiveShadow = false;
  // and what it does, painted: light on the velvet, light on the floor round
  // the plinth (less of both where the lids hold real lamps), and under it
  // all the shadow where the plinth stands
  const real = B.tier === 'high';
  const flat = (size, y) => keep(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(0, y, 0));
  const painted = (geo, color, opacity, blending, order) => {
    const mesh = each(geo, keep(new THREE.MeshBasicMaterial({ color, map: disc, transparent: true, opacity, depthWrite: false, blending, toneMapped: blending !== THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })), { shadow: false });
    mesh.receiveShadow = false;
    mesh.renderOrder = order;
    return mesh;
  };
  painted(flat(3.3, 0.012), 0x000000, real ? 0.6 : 0.72, THREE.NormalBlending, 1);
  // (and a tighter, darker one right at the plinth's foot, where the wide one
  // alone left the plinth standing on the floor rather than in it; and one
  // under each lectern's foot, which stood on the slabs with none)
  painted(flat(1.9, 0.0125), 0x000000, 0.5, THREE.NormalBlending, 1);
  const underLectern = each(flat(0.95, 0.0125), keep(new THREE.MeshBasicMaterial({ color: 0x000000, map: disc, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })), { scaled: false, out: true, shadow: false });
  underLectern.receiveShadow = false;
  underLectern.renderOrder = 1;
  const pools = painted(flat(4.4, 0.016), LAMP, 1, THREE.AdditiveBlending, 2);
  painted(flat(1.5, PH + 0.006), LAMP, real ? 0.1 : 0.16, THREE.AdditiveBlending, 2);
  // a soft beam down onto each case from over it
  const beams = each(keep(new THREE.CylinderGeometry(0.42, 1.25, 5.2, 28, 1, true).translate(0, PH + CH + 2.7, 0)), beam, { shadow: false });
  beams.receiveShadow = false;
  beams.renderOrder = 4;

  // the plaques: one sheet, a quad to each lectern
  const cell = B.tier === 'low' ? [512, 256] : [768, 384];
  const cols = 4;
  const rows = Math.ceil(n / cols);
  const quads = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(PLAQUE.w, PLAQUE.h);
    const uv = g.attributes.uv;
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / cols, 1 - (cy + 1 - uv.getY(k)) / rows);
    g.translate(0, 0, 0.029).rotateX(PLAQUE.tilt).translate(0, PLAQUE.y, lecternOut(spots[i].s)).applyMatrix4(frameOf(i, 1));
    quads.push(g);
  }
  // (and the plaque next to nothing of it: its black enamel went grey)
  const plaqueMat = mats.own(keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, envMapIntensity: 0.08, emissive: 0xffffff, emissiveIntensity: 0.22 })));
  const plaques = new THREE.Mesh(merged(quads), plaqueMat);
  plaques.receiveShadow = true;
  group.add(plaques);
  const ready = plaqueSheet(
    exhibits.map((ex, i) => ({ wing: ex.wing, title: ex.title, number: i === 0 ? 'Exhibit Zero' : `Exhibit ${String(i).padStart(2, '0')}` })),
    { cell, cols },
  ).then((tex) => {
    keep(tex);
    tex.anisotropy = anisoFor('text', B.aniso, renderer.capabilities.getMaxAnisotropy());
    plaqueMat.map = plaqueMat.emissiveMap = tex;
    plaqueMat.needsUpdate = true;
  });

  // each exhibit's own frame, for its prop; and what the pointer finds of it
  // (a drum for the plinth and case, a slab for the lectern: neither is drawn)
  const proxy = keep(new THREE.MeshBasicMaterial());
  const drum = keep(new THREE.CylinderGeometry(1.06, 1.06, PH + CH + 0.1, 12).translate(0, (PH + CH + 0.1) / 2, 0));
  const slab = keep(new THREE.BoxGeometry(PLAQUE.w + 0.2, 1.5, 0.5).translate(0, 0.75, 0));
  spots.forEach((spot, i) => {
    const g = new THREE.Group();
    g.position.set(spot.x, 0, spot.z);
    g.rotation.y = spot.yaw;
    const body = new THREE.Mesh(drum, proxy);
    body.scale.setScalar(spot.s);
    const stand = new THREE.Mesh(slab, proxy);
    stand.position.z = lecternOut(spot.s);
    for (const p of [body, stand]) {
      p.visible = false; // (a ray still finds it)
      p.userData.exhibit = i;
      g.add(p);
    }
    group.add(g);
    groups.push(g);
    pickables.push(g);
    const ph = PH * spot.s;
    const dir = new THREE.Vector3(Math.sin(spot.yaw), 0, Math.cos(spot.yaw));
    poses.push(i === 0 ? { target: new THREE.Vector3(0, ph + 1.1, 0), camera: new THREE.Vector3(0, ph + 2.6, 8.5) } : { target: g.position.clone().setY(1.7), camera: g.position.clone().addScaledVector(dir, 5.6).setY(3.1) });
  });

  // the real lamps. They hang a little over the lid, not in it: a point of
  // light a hand's width from the top of a tall exhibit burns it white, and
  // from over the case it falls on the whole of it (the brass takes no shadow)
  const OVER = 0.9;
  const REAL = 4;
  const bulbs = real ? Array.from({ length: Math.min(REAL, n) }, () => {
    const lamp = new THREE.PointLight(LAMP, 0, 7.5, 1.8);
    lamp.userData = { at: -1, to: -1, lit: 0 };
    group.add(lamp);
    return lamp;
  }) : [];
  // and the one that follows the eye, where there are none (not on the low tier: it has no light to spare)
  let follow = null;
  if (B.tier === 'mid') {
    follow = new THREE.SpotLight(LAMP, 0, 9, 0.5, 0.7, 1.6);
    group.add(follow, follow.target);
  }
  let attending = -1;
  let lit = 0;
  let hover = -1;
  const tint = new THREE.Color();

  return {
    group,
    groups,
    pickables,
    poses,
    ready,
    top: (i) => PH * spots[i].s + 0.005,
    attend(i) {
      attending = typeof i === 'number' && i >= 0 && i < n ? i : -1;
    },
    setHover(i) {
      hover = i;
    },
    // from under the island's floor (a station, its stair, the rock) the
    // floor hides the cases: each case and its prop isn't drawn, and with
    // all of them hidden, the plinths, lecterns and lamps aren't either. The
    // beams over them reach higher, and go when the last of them is hidden
    cull(eye) {
      let cases = false;
      let tall = false;
      spots.forEach((spot, i) => {
        groups[i].visible = !underFloor(eye, { x: spot.x, z: spot.z, r: 1.06 * spot.s, h: (PH + CH) * spot.s });
        cases ||= !underFloor(eye, { x: spot.x, z: spot.z, r: lecternOut(spot.s) + 1, h: (PH + CH) * spot.s });
        tall ||= !underFloor(eye, { x: spot.x, z: spot.z, r: 1.3 * spot.s, h: (PH + CH + 5.3) * spot.s });
      });
      for (const part of group.children) if (part.isInstancedMesh || part === plaques) part.visible = part === beams ? tall : cases;
      // (the real lamps to the cases nearest the eye: one let go goes dark, then lands where it's wanted)
      if (bulbs.length) {
        const want = nearestLamps(eye, spots, bulbs.length, bulbs.map((b) => b.userData.to).filter((i) => i >= 0));
        for (const b of bulbs) if (!want.includes(b.userData.to)) b.userData.to = -1;
        for (const i of want) if (!bulbs.some((b) => b.userData.to === i)) bulbs.find((b) => b.userData.to < 0).userData.to = i;
      }
    },
    update(dt, t) {
      // the pool round each plinth breathes a little, and the one pointed at
      // comes up; under a case a real lamp has come to, it gives way to that
      // lamp's light (the painted one stays a little, for the velvet's bounce)
      for (let i = 0; i < n; i++) {
        const on = i === hover || i === attending;
        const held = bulbs.find((b) => b.userData.at === i)?.userData.lit ?? 0;
        const want = (real ? 0.025 : 0.055) * (1 - 0.65 * held) * (on ? 1.8 : 1 + Math.sin(t * 1.3 + i * 1.7) * 0.12);
        const now = pools.userData.at?.[i] ?? want;
        const next = now + (want - now) * Math.min(1, dt * 6);
        (pools.userData.at ??= [])[i] = next;
        pools.setColorAt(i, tint.setScalar(next));
      }
      pools.instanceColor.needsUpdate = true;
      for (const b of bulbs) {
        const u = b.userData;
        if (u.at !== u.to) {
          u.lit += (0 - u.lit) * Math.min(1, dt * 10);
          if (u.lit < 0.02 && u.to >= 0) {
            const spot = spots[u.to];
            u.at = u.to;
            b.position.set(spot.x, (PH + CH + OVER) * spot.s, spot.z);
            b.distance = 7.5 * spot.s;
          }
        } else u.lit += (1 - u.lit) * Math.min(1, dt * 4);
        b.intensity = u.at >= 0 ? 5 * u.lit * spots[u.at].s ** 2 : 0;
      }
      if (follow) {
        const to = attending >= 0 ? attending : hover;
        if (to >= 0 && to < n) {
          const spot = spots[to];
          // (dark before it moves: a lamp isn't seen sliding between cases)
          if (follow.userData.at !== to && lit > 0.02) lit += (0 - lit) * Math.min(1, dt * 10);
          else {
            follow.userData.at = to;
            follow.position.set(spot.x, (PH + CH + OVER) * spot.s, spot.z);
            follow.target.position.set(spot.x, 0, spot.z);
            follow.distance = 9 * spot.s;
            lit += (1 - lit) * Math.min(1, dt * 4);
          }
        } else lit += (0 - lit) * Math.min(1, dt * 4);
        follow.intensity = 22 * lit * (spots[follow.userData.at ?? 0]?.s ?? 1) ** 2;
      }
    },
    dispose() {
      for (const d of made) d.dispose();
    },
  };
}
