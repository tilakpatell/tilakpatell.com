// Rick's portal gun, in the hand (gunplay.js's GUNS.portal, so the map's
// landings and the planet flight's walk carry the same one): the pale boxy
// housing with its side plates and screws, the glass tube of green fluid
// standing on its top, the red four-digit display and the dial under it at
// the back, the emitter at the front in its collar of fins with three prongs
// round the lens, the grip, the trigger and its guard. Built in code as
// every gun in the hand is (./kit.js's frame: metres, +z the muzzle, +y the
// sights, the grip at the origin), but modelled part by part rather than
// from a handful of boxes: every curve turned with lib/detail's segments
// (twice as many at ultra), every edge rounded, the parts merged by material
// so it draws in a few calls, and its maps painted at the device's size
// (./portalGunPaint.js: the wear 8,192 texels at ultra).
//
// It moves by itself: the fluid rises, the display flickers, the status
// lights blink and the lens breathes, from the clock, as it's drawn (one
// mesh's onBeforeRender, so nothing has to step it). A shot or a harvest is
// told to it: g.userData.portalGun = { fire(), harvest(on), set(text) }, the
// lens flaring and the dial turning after a shot, the lens held bright and
// the fluid racing while it harvests.
//
//   PORTAL_GUN: where its parts are (the muzzle, the tube, the display), for the tests and whoever aims by it
//   portalGunMaps(level, text) → Promise<{ wear, fluid, screen, label }>: its painted maps, made once and shared
//   buildPortalGun(g, owned, { level, text }) → g, the parts added, `owned` given what to dispose

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail, detailLevel, seg } from '../../../lib/detail';
import { sharpen } from '../../../lib/three/textures';
import { paintDisplay, paintFluid, paintLabel, paintWear } from './portalGunPaint';

export const PORTAL_GUN = {
  axis: 0.045, // the emitter's height over the grip's top
  muzzle: [0, 0.045, 0.172],
  body: { at: [0, 0.04, 0.04], size: [0.062, 0.062, 0.15] },
  tube: { at: [0, 0.071, 0.045], r: 0.019, tall: 0.062 },
  display: { at: [0, 0.0655, -0.0305], size: [0.042, 0.0158], tilt: 0.72 },
  dial: { at: [0, 0.034, -0.0372], r: 0.0125 },
  grip: { at: [0, -0.03, -0.01], size: [0.03, 0.085, 0.034], tilt: 0.26 },
  green: '#3dff32',
};

// The maps, painted once a level and a text and shared by every gun built
// after (the hand's and the one out of your own eyes): each a turn of the
// event loop apart, after the gun's first frame, so the gun never waits on
// its paint and a frame never holds all four.
const painted = new Map();
const later = (fn) =>
  new Promise((resolve) => {
    setTimeout(() => {
      try {
        resolve(fn());
      } catch {
        resolve(null); // (a canvas with no 2D context: the plain materials)
      }
    }, 0);
  });
export function portalGunMaps(level, text) {
  const key = `${level}|${text}`;
  if (!painted.has(key)) {
    const tex = (canvas, opts) => (canvas ? sharpen(new THREE.CanvasTexture(canvas), opts) : null);
    painted.set(
      key,
      (async () => ({
        screen: tex(await later(() => paintDisplay(text, level)), { color: true, wrap: false }),
        fluid: tex(await later(() => paintFluid(level)), { color: true, wrap: true }),
        label: tex(await later(() => paintLabel(level)), { color: true, wrap: false }),
        wear: tex(await later(() => paintWear(level)), { color: true, wrap: true }),
      }))(),
    );
  }
  return painted.get(key);
}

export function buildPortalGun(g, owned = [], { level = detailLevel(), text = 'C137' } = {}) {
  const P = PORTAL_GUN;
  const n = (k, min) => seg(k, { level, min });
  const keep = (o) => (owned.push(o), o);
  const std = (c, extra) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.1, ...extra }));

  // ── the materials ──
  const coat = detail(level).clearcoat ? { clearcoat: 0.6, clearcoatRoughness: 0.28 } : null;
  const shell = keep(new (coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: '#f2f1ea', roughness: 0.46, metalness: 0.08, ...coat }));
  const plate = std('#c9cdc9', { roughness: 0.42, metalness: 0.35 });
  const steel = std('#aab0b8', { roughness: 0.24, metalness: 0.92 });
  const gunmetal = std('#2b2e34', { roughness: 0.38, metalness: 0.8 });
  const rubber = std('#17181b', { roughness: 0.86, metalness: 0.02 });
  const seam = std('#0d0e10', { roughness: 0.7, metalness: 0.2 });
  const glass = keep(new THREE.MeshPhysicalMaterial({ color: '#d8ffe0', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.26, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false, side: THREE.DoubleSide }));
  const fluid = std(P.green, { roughness: 0.25, emissive: new THREE.Color(P.green), emissiveIntensity: 2.4 });
  const lens = std(P.green, { roughness: 0.12, emissive: new THREE.Color(P.green), emissiveIntensity: 2.6 });
  const glow = std(P.green, { roughness: 0.3, emissive: new THREE.Color(P.green), emissiveIntensity: 1.8 });
  const screen = std('#ff3a2a', { roughness: 0.18, emissive: new THREE.Color('#ff3a2a'), emissiveIntensity: 2.2 });
  const red = std('#d6231c', { roughness: 0.35, emissive: new THREE.Color('#ff2a1a'), emissiveIntensity: 0.9 });
  const amber = std('#ffb02e', { roughness: 0.3, emissive: new THREE.Color('#ffa01e'), emissiveIntensity: 1.6 });
  const label = std('#f1efe6', { roughness: 0.6, metalness: 0 });

  // ── the parts, gathered by material and merged ──
  const lots = new Map();
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3(1, 1, 1);
  const put = (geo, mat, at = [0, 0, 0], rot = null) => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    if (flat !== geo) geo.dispose();
    for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(name)) flat.deleteAttribute(name);
    _q.setFromEuler(_e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0));
    flat.applyMatrix4(_m.compose(new THREE.Vector3(...at), _q, _s));
    if (!lots.has(mat)) lots.set(mat, []);
    lots.get(mat).push(flat);
  };
  const mesh = (geo, mat, name) => {
    const o = new THREE.Mesh(keep(geo), mat);
    o.castShadow = true;
    if (name) o.name = name;
    return o;
  };
  const round = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, n(4, 2), Math.min(r, w / 2, h / 2, d / 2));
  const alongZ = (geo) => geo.rotateX(Math.PI / 2); // (a cylinder or a lathe, built up y, laid toward the muzzle)
  const cyl = (r1, r2, l, k = 32) => new THREE.CylinderGeometry(r2, r1, l, n(k)); // r1 at the bottom (or the back)
  const lathe = (profile, k = 48) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n(k));

  // the housing, its belly rail, the plates on its sides and their screws
  const [bw, bh, bd] = P.body.size;
  const [, by, bz] = P.body.at;
  put(round(bw, bh, bd, 0.009), shell, P.body.at);
  put(round(0.05, 0.016, 0.104, 0.004), gunmetal, [0, 0.006, 0.05]);
  for (const sx of [1, -1]) {
    put(round(0.003, 0.038, 0.112, 0.0012), plate, [sx * (bw / 2 + 0.0006), by - 0.002, bz + 0.004]);
    for (const [y, z] of [
      [0.0145, 0.05],
      [0.0145, -0.05],
      [-0.0145, 0.05],
      [-0.0145, -0.05],
    ]) {
      const at = [sx * (bw / 2 + 0.0026), by - 0.002 + y, bz + 0.004 + z];
      put(cyl(0.0021, 0.0021, 0.0012, 16), steel, at, [0, 0, Math.PI / 2]);
      put(new THREE.BoxGeometry(0.0003, 0.0006, 0.0034), seam, [at[0] + sx * 0.0006, at[1], at[2]], [(y + z) * 30, 0, 0]); // its slot
    }
    // cooling slots, toward the back
    for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.0008, 0.018, 0.0022), seam, [sx * (bw / 2 + 0.0019), by - 0.002, bz - 0.036 + i * 0.0052]);
    // the conduits from the tube's collar down to the emitter's
    const way = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.018, 0.0725, 0.052), new THREE.Vector3(sx * 0.026, 0.0745, 0.07), new THREE.Vector3(sx * 0.0285, 0.066, 0.098), new THREE.Vector3(sx * 0.021, 0.057, 0.121)]);
    put(new THREE.TubeGeometry(way, n(28, 8), 0.0019, n(10, 6)), glow);
    put(new THREE.TorusGeometry(0.0027, 0.0009, n(8, 6), n(16, 8)), steel, [sx * 0.026, 0.0745, 0.07], [0, sx * 0.5, 0]);
  }
  // the seams where the housing's halves meet
  put(new THREE.BoxGeometry(bw + 0.0006, 0.0007, bd - 0.016), seam, [0, by + 0.019, bz]);
  put(new THREE.BoxGeometry(0.0007, bh + 0.0006, bd - 0.018), seam, [0, by, bz]);
  put(new THREE.BoxGeometry(bw + 0.0006, bh + 0.0006, 0.0007), seam, [0, by, bz + 0.052]);

  // the tube: a knurled collar, the glass, the fluid in it, a steel cap and its valve
  const [tx, ty, tz] = P.tube.at;
  const { r: tr, tall } = P.tube;
  put(lathe([[0.0, 0], [0.0262, 0], [0.0262, 0.004], [0.0238, 0.0052], [0.0238, 0.0088], [0.0215, 0.0102], [0.0, 0.0102]]), steel, [tx, ty - 0.001, tz]);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    put(new THREE.BoxGeometry(0.0012, 0.0036, 0.0016), gunmetal, [tx + Math.cos(a) * 0.0264, ty + 0.001, tz + Math.sin(a) * 0.0264], [0, -a, 0]);
  }
  const dome = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    dome.push([Math.cos(a) * tr, tall - tr + Math.sin(a) * tr]);
  }
  const glassMesh = mesh(lathe([[tr, 0], ...dome], 56), glass, 'tube');
  glassMesh.position.set(tx, ty + 0.009, tz);
  glassMesh.renderOrder = 2;
  const fr = tr - 0.0034;
  const level0 = tall * 0.7;
  const fluidMesh = mesh(lathe([[0, 0], [fr, 0], [fr, level0 - 0.003], [fr * 0.82, level0], [0, level0 + 0.0008]], 40), fluid, 'fluid');
  fluidMesh.position.set(tx, ty + 0.0095, tz);
  put(cyl(0.0052, 0.0044, 0.005, 20), steel, [tx, ty + 0.009 + tall + 0.0018, tz]);
  put(new THREE.SphereGeometry(0.003, n(14, 8), n(10, 6)), red, [tx, ty + 0.009 + tall + 0.0052, tz]);
  // four guard rods round the glass, and the ring that holds their tops
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    put(cyl(0.0011, 0.0011, tall * 0.62, 10), steel, [tx + Math.cos(a) * (tr + 0.0018), ty + 0.009 + tall * 0.31, tz + Math.sin(a) * (tr + 0.0018)]);
  }
  put(new THREE.TorusGeometry(tr + 0.0018, 0.0012, n(8, 6), n(48, 16)), steel, [tx, ty + 0.009 + tall * 0.62, tz], [Math.PI / 2, 0, 0]);

  // the display in its hood at the back, tipped toward whoever holds it; the dial under it
  const [dx, dy, dz] = P.display.at;
  const [dw, dh] = P.display.size;
  put(round(dw + 0.01, dh + 0.008, 0.012, 0.0024), gunmetal, [dx, dy, dz], [P.display.tilt, 0, 0]);
  const screenMesh = mesh(new THREE.PlaneGeometry(dw, dh), screen, 'display');
  screenMesh.position.set(dx, dy, dz);
  screenMesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), P.display.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
  screenMesh.translateZ(0.0062);
  const dial = new THREE.Group();
  dial.name = 'dial';
  dial.position.set(...P.dial.at);
  {
    const parts = [alongZ(cyl(P.dial.r, P.dial.r * 0.94, 0.0085, 40)).translate(0, 0, -0.004)];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      parts.push(new THREE.BoxGeometry(0.0012, 0.0016, 0.0078).rotateZ(a).translate(-Math.sin(a) * P.dial.r, Math.cos(a) * P.dial.r, -0.004));
    }
    const knob = mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), gunmetal);
    parts.forEach((p) => p.dispose());
    const mark = mesh(new THREE.BoxGeometry(0.0014, P.dial.r * 0.8, 0.0006), std('#f2f1ea', { roughness: 0.5 }));
    mark.position.set(0, P.dial.r * 0.5, -0.0084);
    dial.add(knob, mark);
  }
  put(alongZ(cyl(0.0152, 0.0152, 0.002, 40)), steel, [P.dial.at[0], P.dial.at[1], P.dial.at[2] + 0.0006]); // its seat
  // two switches and the red button beside the hood, three status lights ahead of the tube
  put(cyl(0.0042, 0.0042, 0.0022, 20), gunmetal, [0.021, by + bh / 2 + 0.0006, -0.006]);
  put(cyl(0.0032, 0.003, 0.0034, 20), red, [0.021, by + bh / 2 + 0.0028, -0.006]);
  for (const x of [-0.022, -0.014]) {
    put(cyl(0.0022, 0.0022, 0.0018, 14), steel, [x, by + bh / 2 + 0.0006, -0.006]);
    put(cyl(0.0009, 0.0012, 0.0062, 10), steel, [x, by + bh / 2 + 0.0034, -0.006 + (x < -0.02 ? 0.0012 : -0.0012)], [x < -0.02 ? 0.4 : -0.4, 0, 0]);
  }
  const lights = [];
  [-0.012, 0, 0.012].forEach((x, i) => {
    put(cyl(0.0028, 0.0028, 0.0012, 16), gunmetal, [x, by + bh / 2 + 0.0004, 0.094]);
    const m = i === 1 ? amber : std(P.green, { roughness: 0.3, emissive: new THREE.Color(P.green), emissiveIntensity: 1.6 });
    const o = mesh(new THREE.SphereGeometry(0.002, n(12, 8), n(8, 6)), m, `light${i}`);
    o.position.set(x, by + bh / 2 + 0.0012, 0.094);
    lights.push(o);
  });

  // the emitter: a stepped collar with fins, the lens in its ring, three prongs closing on it
  const fz = bz + bd / 2; // the housing's front
  const y0 = P.axis;
  put(alongZ(lathe([[0, 0], [0.0285, 0], [0.0285, 0.006], [0.0262, 0.0078], [0.0262, 0.021], [0.0225, 0.0235], [0.0225, 0.029], [0.0172, 0.0322], [0.0, 0.0322]])), plate, [0, y0, fz - 0.002]);
  for (let i = 0; i < 4; i++) put(alongZ(lathe([[0.0262, 0], [0.0296, 0.0004], [0.0296, 0.0016], [0.0262, 0.002]], 48)), steel, [0, y0, fz + 0.0072 + i * 0.0034]);
  put(new THREE.TorusGeometry(0.0158, 0.0022, n(12, 6), n(48, 16)), steel, [0, y0, fz + 0.0312]);
  const lensMesh = mesh(new THREE.SphereGeometry(0.0142, n(32, 12), n(22, 8)), lens, 'lens');
  lensMesh.position.set(0, y0, fz + 0.0318);
  lensMesh.scale.z = 0.62;
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // (leaning in toward the line of fire: its tip nearer the axis than its root)
    const prong = round(0.0056, 0.0072, 0.05, 0.0016);
    prong.rotateX(0.13).rotateZ(a - Math.PI / 2);
    put(prong, steel, [c * 0.0228, y0 + s * 0.0228, fz + 0.03]);
    put(new THREE.SphereGeometry(0.0022, n(12, 8), n(8, 6)), glow, [c * 0.0192, y0 + s * 0.0192, fz + 0.0545]);
  }

  // the trigger in its guard
  put(new THREE.TorusGeometry(0.017, 0.0021, n(10, 6), n(28, 10), Math.PI), gunmetal, [0, -0.004, 0.031], [Math.PI, Math.PI / 2, 0]);
  put(round(0.0052, 0.021, 0.0068, 0.0018), steel, [0, -0.004, 0.032], [0.32, 0, 0]);
  // the grip's ribs, its butt cap and the lanyard ring under it
  const G = P.grip;
  for (let i = 0; i < 7; i++) {
    const t = -0.03 + i * 0.01;
    put(round(G.size[0] + 0.0022, 0.0036, G.size[2] + 0.0022, 0.0014), rubber, [0, G.at[1] + t * Math.cos(G.tilt), G.at[2] - t * Math.sin(G.tilt)], [G.tilt, 0, 0]);
  }
  put(round(G.size[0] + 0.003, 0.005, G.size[2] + 0.003, 0.002), steel, [0, G.at[1] - 0.0425 * Math.cos(G.tilt), G.at[2] + 0.0425 * Math.sin(G.tilt)], [G.tilt, 0, 0]);
  put(new THREE.TorusGeometry(0.0042, 0.001, n(8, 6), n(20, 10)), steel, [0, G.at[1] - 0.05, G.at[2] + 0.012], [0, Math.PI / 2, 0]);

  for (const [mat, list] of lots) {
    const merged = mergeGeometries(list);
    list.forEach((x) => x.dispose());
    if (merged) g.add(mesh(merged, mat));
  }
  // (the grip keeps its own mesh and name: gunplay.js closes the fingers round it)
  const grip = mesh(round(...G.size, 0.006), rubber, 'grip');
  grip.position.set(...G.at);
  grip.rotation.x = G.tilt;
  g.add(grip, glassMesh, fluidMesh, screenMesh, dial, lensMesh, ...lights);
  const labelMesh = mesh(new THREE.PlaneGeometry(0.044, 0.022), label, 'label');
  labelMesh.position.set(bw / 2 + 0.0023, by - 0.002, bz + 0.016);
  labelMesh.rotation.y = Math.PI / 2;
  labelMesh.visible = false; // (till its map is painted)
  g.add(labelMesh);
  // the maps, as they're painted (a gun put away before then takes none)
  let fluidMap = null;
  let gone = false;
  owned.push({ dispose: () => (gone = true) });
  portalGunMaps(level, text).then((maps) => {
    if (gone) return;
    const wears = (m, bump) => {
      if (!maps.wear) return;
      m.map = m.bumpMap = maps.wear;
      m.bumpScale = bump;
      m.needsUpdate = true;
    };
    wears(shell, 0.35);
    wears(plate, 0.5);
    if (maps.fluid) {
      fluidMap = maps.fluid;
      fluid.color.set('#ffffff');
      fluid.emissive.set('#ffffff');
      fluid.map = fluid.emissiveMap = maps.fluid;
      fluid.needsUpdate = true;
    }
    if (maps.screen) {
      screen.color.set('#0a0a0a');
      screen.emissive.set('#ffffff');
      screen.emissiveMap = maps.screen;
      screen.needsUpdate = true;
    }
    if (maps.label) {
      label.color.set('#ffffff');
      label.map = maps.label;
      label.needsUpdate = true;
      labelMesh.visible = true;
    }
  });
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(...P.muzzle);
  g.add(muzzle);

  // ── what moves ──
  const st = { flare: 0, spin: 0, harvest: false, last: null };
  const step = () => {
    const now = performance.now() / 1000;
    const dt = st.last == null ? 0 : Math.min(0.1, Math.max(0, now - st.last));
    st.last = now;
    st.flare = Math.max(0, st.flare - dt * 2.6);
    st.spin = Math.max(0, st.spin - dt * 1.4);
    const busy = st.harvest ? 1 : 0;
    if (fluidMap) fluidMap.offset.y = (fluidMap.offset.y - dt * (0.06 + st.flare * 0.5 + busy * 0.45)) % 1;
    fluidMesh.scale.y = 1 + Math.sin(now * 2.1) * 0.012 - st.flare * 0.05;
    fluid.emissiveIntensity = 2.2 + Math.sin(now * 3.3) * 0.25 + st.flare * 2 + busy * 1.2;
    lens.emissiveIntensity = 2.2 + Math.sin(now * 5.1) * 0.35 + st.flare * 7 + busy * (2.4 + Math.sin(now * 31) * 0.8);
    glow.emissiveIntensity = 1.5 + Math.sin(now * 5.1 + 1) * 0.3 + st.flare * 3 + busy * 1.6;
    // (the display: a steady glow with a flicker now and then, and a stutter after a shot)
    const blink = Math.sin(now * 61) * Math.sin(now * 7.3) > 0.93 ? 0.55 : 1;
    screen.emissiveIntensity = 2.2 * blink * (st.flare > 0.5 && Math.sin(now * 90) > 0 ? 0.3 : 1);
    lights.forEach((o, i) => (o.material.emissiveIntensity = i === 1 ? (busy || st.flare > 0.05 ? 2.6 : 0.25) : (Math.sin(now * 2.4 + i * 1.7) > -0.2 ? 1.8 : 0.3)));
    dial.rotation.z += dt * st.spin * 9;
    // (drawn in a mirrored frame, as the map's view out of their eyes draws it, its digits and its label are turned
    // back so they read)
    const flip = g.matrixWorld.determinant() < 0 ? -1 : 1;
    screenMesh.scale.x = flip;
    labelMesh.scale.x = flip;
  };
  // (stepped as it's drawn, once a frame however many passes draw it)
  let stamp = -1;
  glassMesh.onBeforeRender = (renderer) => {
    const f = renderer?.info?.render?.frame ?? -2;
    if (f === stamp) return;
    stamp = f;
    step();
  };
  g.userData.portalGun = {
    fire() {
      st.flare = 1;
      st.spin = 1;
    },
    harvest(on) {
      st.harvest = Boolean(on);
    },
    step,
    state: st,
  };
  return g;
}
