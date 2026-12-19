// What the four gun stations are built from (./index.js says what a station
// is): their own materials and textures, freed with the station, never by
// the cockpits' freeKit; the grips with their triggers; the sight screen that
// reads the guns; glass ribbed with frame; a gun's barrels; a plated shell of
// revolution (a hull's top, a saucer, a ring). Built from code, as the
// cockpits are (../kit.js), nothing downloaded.
//
//   owner() → { mat(material), geo(geometry), tex(texture), keep(x), dispose() }:
//     what a station made, kept to free in one go (`keep`: a thing alone, not
//     its maps: a copy of a loaded model's material, whose maps the cache holds)
//   plating(own, { base, cols, rows, seed, rx, ry, metalness, roughness }) →
//     a plated MeshStandardMaterial (../kit.js's maps, owned here): roughness
//     in the finish map's green and metal in its blue, binary (paint 0, bare
//     metal 255: ../panelFinish.js), so a painted plate is never part metal
//   grips(own, { metal, rubber, at, apart }) → { group, pull(k) }: two
//     handles with triggers, pulled as the guns fire (0…1)
//   sight(own, { w, h, colour, title, crt }) → { mesh, tick(t, read) }: the sight
//     screen (the design's A3): the heat, where the guns point, the target
//     (`crt`: a tube's face, its phosphor's glow and its corners falling dark);
//     read: { heat, locked, yaw, pitch, blocked, target: { name, range } | null }
//   ribbedGlass(own, { radius, yaw: [a, b], tilt: [a, b], ribs, rings, frame,
//     glass }) → Group: a piece of a sphere round the eye, framed (no `frame`:
//     the pane alone, for a frame a model brings)
//   capGlass(own, { radius, angle, glass }) → Mesh: a round pane ahead (−z),
//     `angle` its edge off the axis: a porthole's glass
//   paneGlass(own) → the stations' glass: clear, a faint rim, no milky wash
//   barrels(own, { count, length, radius, apart, mat, tip }) → { group, kick(k) }
//   shell(own, profile, mat, { segments }) → Mesh: a lathe of [r, y] points
//   lampAt(group, at, colour, size) → a glow sprite at a lamp (its light is
//     the rig's: rigLights.js)

import * as THREE from 'three';
import { glassMat, glowSprite, platingMaps, rng, tubeAlong } from '../kit';

export function owner() {
  const things = new Set();
  const keep = (x) => {
    if (x) things.add(x);
    return x;
  };
  return {
    mat(m) {
      keep(m);
      for (const k of ['map', 'bumpMap', 'roughnessMap', 'emissiveMap', 'alphaMap', 'normalMap']) keep(m[k]);
      return m;
    },
    geo: keep,
    tex: keep,
    keep,
    dispose() {
      for (const x of things) x.dispose?.();
      things.clear();
    },
  };
}

// (the kit's plating maps, cloned to repeat and kept by the station: the kit's
// own are freed with the cockpits, not with this)
export function plating(own, { base = '#8b8a84', cols = 4, rows = 3, seed = 3, rx = 1, ry = 1, metalness = 1, roughness = 1, grime = 0.35, scuffs = 40, bump = 0.6, color = 0xffffff } = {}) {
  const maps = platingMaps({ base, cols, rows, seed, grime, scuffs });
  const rep = (t) => {
    if (!t) return null;
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    return own.tex(c);
  };
  const finish = rep(maps.rough);
  return own.mat(new THREE.MeshStandardMaterial({ color, map: rep(maps.map), bumpMap: rep(maps.bump), bumpScale: bump, roughnessMap: finish, metalnessMap: finish, roughness, metalness }));
}

export function grips(own, { metal, rubber, at = [0, -0.3, -0.45], apart = 0.36 } = {}) {
  const group = new THREE.Group();
  group.position.set(...at);
  const bar = own.geo(new THREE.CylinderGeometry(0.016, 0.016, apart + 0.08, 16));
  const cross = new THREE.Mesh(bar, metal);
  cross.rotation.z = Math.PI / 2;
  group.add(cross);
  const handle = own.geo(new THREE.CapsuleGeometry(0.022, 0.11, 6, 16));
  const guard = own.geo(tubeAlong([[0, -0.07, 0], [0, -0.08, -0.04], [0, -0.02, -0.06], [0, 0.03, -0.045]], 0.005, { segs: 16, radial: 6 }));
  const trigger = own.geo(new THREE.BoxGeometry(0.012, 0.03, 0.012));
  const pulls = [];
  for (const side of [-1, 1]) {
    const h = new THREE.Group();
    h.position.set((side * apart) / 2, -0.06, 0);
    h.rotation.x = -0.25;
    const grip = new THREE.Mesh(handle, rubber);
    h.add(grip);
    h.add(new THREE.Mesh(guard, metal));
    const t = new THREE.Mesh(trigger, metal);
    t.position.set(0, 0.0, -0.03);
    h.add(t);
    pulls.push(t);
    // (the thumb's fire button, red, on the top of each)
    const cap = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12)), own.mat(new THREE.MeshStandardMaterial({ color: 0x8a1410, emissive: 0xff2a1a, emissiveIntensity: 0.4, roughness: 0.4 })));
    cap.position.set(0, 0.082, 0);
    h.add(cap);
    group.add(h);
  }
  return {
    group,
    pull(k) {
      for (const t of pulls) t.position.z = -0.03 + 0.009 * k;
    },
  };
}

export function sight(own, { w = 0.2, h = 0.12, colour = '#7dffb0', title = 'GUNS', crt = false } = {}) {
  const px = 320;
  const ph = Math.round((px * h) / w);
  const c = document.createElement('canvas');
  c.width = px;
  c.height = ph;
  const g = c.getContext('2d');
  const tex = own.tex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mesh = new THREE.Mesh(own.geo(new THREE.PlaneGeometry(w, h)), own.mat(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) })));
  let last = -1;
  const draw = (t, r) => {
    g.fillStyle = '#020604';
    g.fillRect(0, 0, px, ph);
    // scan lines
    g.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = (t * 30) % 4; y < ph; y += 4) g.fillRect(0, y, px, 1);
    g.font = `bold ${Math.round(ph * 0.13)}px ui-monospace, monospace`;
    g.fillStyle = colour;
    g.textBaseline = 'top';
    g.fillText(title, 10, 8);
    // the heat
    const heat = Math.max(0, Math.min(1, r?.heat ?? 0));
    g.strokeStyle = colour;
    g.lineWidth = 2;
    g.strokeRect(10, ph - 26, px - 20, 14);
    g.fillStyle = r?.locked ? '#ff3b30' : heat > 0.7 ? '#ffb02e' : colour;
    g.fillRect(12, ph - 24, (px - 24) * heat, 10);
    g.fillStyle = colour;
    g.fillText(r?.locked ? 'VENTING' : 'HEAT', 10, ph - 46);
    // where the guns point, round the ship: a dial
    const cx = px - 60;
    const cy = 58;
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    g.stroke();
    const yaw = r?.yaw ?? 0;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx - Math.sin(yaw) * 30, cy - Math.cos(yaw) * 30);
    g.stroke();
    g.fillStyle = r?.blocked ? '#ff3b30' : colour;
    g.fillText(r?.blocked ? 'BLOCKED' : `${Math.round((((yaw * 180) / Math.PI) % 360 + 360) % 360)}°`, 10, 34);
    g.fillStyle = colour;
    g.fillText(`EL ${Math.round(((r?.pitch ?? 0) * 180) / Math.PI)}°`, 10, 58);
    if (r?.target) {
      g.fillText(`${r.target.name}`.slice(0, 14).toUpperCase(), 10, 82);
      g.fillText(`${Math.round(r.target.range)} U`, 10, 104);
    }
    if (crt) {
      // (the tube's face: its corners fall dark, as a curved screen's do)
      const edge = g.createRadialGradient(px / 2, ph / 2, ph * 0.35, px / 2, ph / 2, px * 0.62);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, 'rgba(0,0,0,0.72)');
      g.fillStyle = edge;
      g.fillRect(0, 0, px, ph);
    }
  };
  draw(0, null);
  tex.needsUpdate = true;
  return {
    mesh,
    tick(t, read) {
      const f = Math.floor(t * 10); // (ten a second at most: the design's A3)
      if (f === last) return;
      last = f;
      draw(t, read);
      tex.needsUpdate = true;
    },
  };
}

// (clear: nothing face on, a faint clean rim where it turns from you, no smudge
// or tint to wash the view milky; the live probe's reflection lies over it,
// ../liveProbe.js, at `shine` of its share, so the lit well is not a veil
// over the stars face on and still sheens at the edge)
export const PANE = Object.freeze({ tint: '#eef3f7', opacity: 0, rim: 0.08, smudge: 0, shine: 0.4 });
export const paneGlass = (own) => {
  const m = own.mat(glassMat(PANE));
  m.userData.shine = PANE.shine;
  return m;
};

export function capGlass(own, { radius = 0.965, angle = 1.26, glass = null } = {}) {
  // (three's sphere is round +y: its cap turned to face −z, ahead)
  const geo = own.geo(new THREE.SphereGeometry(radius, 48, 16, 0, Math.PI * 2, 0, angle).rotateX(-Math.PI / 2));
  const pane = new THREE.Mesh(geo, glass ?? paneGlass(own));
  pane.renderOrder = 10;
  return pane;
}

export function ribbedGlass(own, { radius = 1, yaw = [-1.3, 1.3], tilt = [0.08, 1.75], ribs = 9, rings = 2, frame = null, glass = null, tube = 0.018 } = {}) {
  const group = new THREE.Group();
  // (three's sphere puts a vertex at x = −cos φ sin θ, z = sin φ sin θ, θ from
  // straight up: φ = 3π/2 + yaw is the way `yaw` turns, left positive, 0 ahead)
  const geo = own.geo(new THREE.SphereGeometry(radius, 48, 24, (3 * Math.PI) / 2 + yaw[0], yaw[1] - yaw[0], tilt[0], tilt[1] - tilt[0]));
  const pane = new THREE.Mesh(geo, glass ?? paneGlass(own));
  pane.renderOrder = 10;
  group.add(pane);
  if (!frame) return group;
  const at = (phi, theta, r = radius) => [-r * Math.sin(theta) * Math.sin(phi), r * Math.cos(theta), -r * Math.sin(theta) * Math.cos(phi)];
  const ribGeo = [];
  for (let i = 0; i <= ribs; i++) {
    const phi = yaw[0] + ((yaw[1] - yaw[0]) * i) / ribs;
    const pts = [];
    for (let k = 0; k <= 12; k++) pts.push(at(phi, tilt[0] + ((tilt[1] - tilt[0]) * k) / 12, radius + tube));
    ribGeo.push(own.geo(tubeAlong(pts, tube, { segs: 24, radial: 6 })));
  }
  for (let j = 0; j <= rings; j++) {
    const theta = tilt[0] + ((tilt[1] - tilt[0]) * j) / rings;
    const pts = [];
    for (let k = 0; k <= 24; k++) pts.push(at(yaw[0] + ((yaw[1] - yaw[0]) * k) / 24, theta, radius + tube));
    ribGeo.push(own.geo(tubeAlong(pts, tube * 1.2, { segs: 48, radial: 6 })));
  }
  for (const gg of ribGeo) group.add(new THREE.Mesh(gg, frame));
  return group;
}

export function barrels(own, { count = 2, length = 1.6, radius = 0.035, apart = 0.16, mat, tip = null } = {}) {
  const group = new THREE.Group();
  const tube = own.geo(new THREE.CylinderGeometry(radius * 0.8, radius, length, 16, 1, false));
  tube.rotateX(Math.PI / 2);
  tube.translate(0, 0, -length / 2);
  const jacket = own.geo(new THREE.CylinderGeometry(radius * 1.6, radius * 1.6, length * 0.35, 16));
  jacket.rotateX(Math.PI / 2);
  jacket.translate(0, 0, -length * 0.2);
  const flash = own.geo(new THREE.CylinderGeometry(radius * 1.25, radius * 1.1, length * 0.08, 16));
  flash.rotateX(Math.PI / 2);
  flash.translate(0, 0, -length);
  const each = [];
  for (let i = 0; i < count; i++) {
    const b = new THREE.Group();
    b.position.x = (i - (count - 1) / 2) * apart;
    b.add(new THREE.Mesh(tube, mat), new THREE.Mesh(jacket, mat), new THREE.Mesh(flash, tip ?? mat));
    group.add(b);
    each.push(b);
  }
  return {
    group,
    // (the recoil: each barrel back a little in turn as the guns fire)
    kick(k, t = 0) {
      each.forEach((b, i) => {
        b.position.z = k * 0.05 * Math.max(0, Math.sin(t * 40 + i * 1.7));
      });
    },
  };
}

export function shell(own, profile, mat, { segments = 96, phi = [0, Math.PI * 2] } = {}) {
  const geo = own.geo(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments, phi[0], phi[1] - phi[0]));
  return new THREE.Mesh(geo, mat);
}

export function lampAt(group, at, colour, size = 0.08) {
  const s = glowSprite(colour, size, 0.85);
  s.position.set(...at);
  group.add(s);
  return s;
}

// a few boxes scattered on a surface, one draw (panels, vents, greebles on a hull)
export function scatterBoxes(own, mat, { count = 40, seed = 7, place }) {
  const r = rng(seed);
  const geo = own.geo(new THREE.BoxGeometry(1, 1, 1));
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const at = place(r, i);
    p.set(...at.at);
    s.set(...at.size);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), at.spin ?? 0);
    mesh.setMatrixAt(i, m.compose(p, q, s));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
