// The universe map's shared kit: what the planets (planets.js) and the
// stations (stations.js) are both made with. Small canvas paintings, a
// seeded random, geometries merged into one, things on orbits, models fitted
// to a size, holograms in a ring, and the stations' plated hull.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharpen } from '../../lib/three/textures';
import { makeCanvas } from '../../lib/canvas';

// A tiling copy of a texture (the image is shared; the repeat is its own).
export function tiled(t, nx, ny) {
  if (!t) return null;
  const c = t.clone();
  c.wrapS = THREE.RepeatWrapping;
  c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(nx, ny);
  c.needsUpdate = true;
  return c;
}

export function rng(id) {
  let s = [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function paint(draw, w, h) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  sharpen(t);
  return t;
}

// Something going round: a tilted plane, turning, with a holder out at `radius`.
export function orbit(parent, { radius, tilt = 0, yaw = 0, speed = 0.2, phase = 0 }) {
  const plane = new THREE.Group();
  plane.rotation.set(tilt, yaw, 0);
  parent.add(plane);
  const pivot = new THREE.Group();
  plane.add(pivot);
  const holder = new THREE.Group();
  holder.position.x = radius;
  pivot.add(holder);
  return { plane, pivot, holder, set: (t) => (pivot.rotation.y = phase + t * speed) };
}

// A model centred on its own middle and scaled so its longest side is `size`.
export function fit(root, size) {
  const box = new THREE.Box3().setFromObject(root);
  const dims = box.getSize(new THREE.Vector3());
  root.position.sub(box.getCenter(new THREE.Vector3()));
  const holder = new THREE.Group();
  holder.add(root);
  holder.scale.setScalar(size / Math.max(dims.x, dims.y, dims.z, 1e-6));
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if ('metalness' in m) m.metalness = 0;
      if ('roughness' in m) m.roughness = Math.max(m.roughness ?? 1, 0.75);
    }
  });
  return holder;
}

// Geometries placed by [geometry, position, rotation, scale], merged into one.
export function parts(list) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const geos = list.map(([geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    m.compose(new THREE.Vector3(...pos), q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    return g.applyMatrix4(m);
  });
  const merged = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return merged;
}

export const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity });

// Turn something to face the camera every frame (undo its parents' turns,
// then take the camera's).
export function facing(mesh) {
  const q = new THREE.Quaternion();
  return (t, camera) => {
    if (!camera || !mesh.parent) return;
    mesh.parent.getWorldQuaternion(q);
    mesh.quaternion.copy(q.invert()).multiply(camera.quaternion);
  };
}

export function rounded(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A small hologram tile, for what a station holds (a project, a company): a
// pane of dark glass with the words in the house's face (Archivo), drawn at
// twice the texels it covers at the ring's distance so it stays crisp, and a
// thin lit edge round it, brighter than white so the bloom gives it a hairline
// glow (a mesh of its own, not a stroke in the picture). The face is the
// page's own webfont: drawn at once in whatever is in, and again once it is.
const TILE_W = 1024;
const TILE_H = 288;
const FACE = '"Archivo Variable", Archivo, ui-sans-serif, system-ui, sans-serif';
function drawTile(g, w, h, title, sub, color) {
  g.clearRect(0, 0, w, h);
  rounded(g, 4, 4, w - 8, h - 8, 22);
  g.fillStyle = 'rgba(7, 13, 22, 0.8)';
  g.fill();
  g.fillStyle = color;
  g.fillRect(40, sub ? h * 0.2 : h * 0.34, 6, sub ? h * 0.6 : h * 0.32); // (a rule in its colour beside the words)
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.font = `700 78px ${FACE}`;
  if ('letterSpacing' in g) g.letterSpacing = '1px';
  g.fillText(title, 70, sub ? h * 0.38 : h / 2, w - 110);
  if (sub) {
    g.fillStyle = 'rgba(232, 238, 246, 0.82)';
    g.font = `500 44px ${FACE}`;
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.fillText(sub, 70, h * 0.71, w - 110);
  }
}
function tileEdge(w, h, color) {
  const r = h * 0.075;
  const t = h * 0.012; // (a hairline at the ring's distance)
  const outline = (shape, x, y, ww, hh, rr) => {
    shape.moveTo(x + rr, y);
    shape.lineTo(x + ww - rr, y);
    shape.quadraticCurveTo(x + ww, y, x + ww, y + rr);
    shape.lineTo(x + ww, y + hh - rr);
    shape.quadraticCurveTo(x + ww, y + hh, x + ww - rr, y + hh);
    shape.lineTo(x + rr, y + hh);
    shape.quadraticCurveTo(x, y + hh, x, y + hh - rr);
    shape.lineTo(x, y + rr);
    shape.quadraticCurveTo(x, y, x + rr, y);
  };
  const shape = new THREE.Shape();
  outline(shape, -w / 2, -h / 2, w, h, r);
  const hole = new THREE.Path();
  outline(hole, -w / 2 + t, -h / 2 + t, w - t * 2, h - t * 2, r - t);
  shape.holes.push(hole);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const edge = new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), mat);
  edge.position.z = 0.0005 * w;
  edge.renderOrder = 5;
  return edge;
}
function holoTile(title, sub, color, w) {
  const tex = paint((g, cw, ch) => drawTile(g, cw, ch, title, sub, color), TILE_W, TILE_H);
  tex.anisotropy = 8;
  const fonts = typeof document !== 'undefined' ? document.fonts : null;
  fonts
    ?.load?.(`700 78px ${FACE}`)
    .then(() => {
      drawTile(tex.image.getContext('2d'), TILE_W, TILE_H, title, sub, color);
      tex.needsUpdate = true;
    })
    .catch(() => {});
  const h = w * (TILE_H / TILE_W);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 4;
  mesh.add(tileEdge(w, h, color));
  return mesh;
}

// Tiles in a slow ring round a station, each turned to face you. They show
// only while you're at the station (or it's picked), fading in and out, so
// the map stays clear from further off.
export function tileRing(p, items, color, { radius, tilt = 0.25, speed = 0.12, bob = 0.04 }) {
  const ring = new THREE.Group();
  ring.rotation.set(tilt, 0, 0);
  ring.visible = false;
  p.group.add(ring);
  let want = 0;
  let shown = 0;
  let last = 0;
  p.focus.push((on) => (want = on ? 1 : 0));
  const tiles = items.map(([title, sub], i) => {
    const tile = holoTile(title, sub, color, radius * 0.44);
    ring.add(tile);
    const face = facing(tile);
    const a0 = (i / items.length) * Math.PI * 2;
    p.tick.push((t, camera) => {
      const a = a0 + t * speed;
      tile.position.set(Math.cos(a) * radius, Math.sin(t * 0.8 + i) * bob, Math.sin(a) * radius);
      face(t, camera);
    });
    return tile;
  });
  p.tick.push((t) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    shown += (want - shown) * Math.min(1, dt * 5 || (want ? 1 : 0)); // (instantly when the clock is stopped)
    ring.visible = shown > 0.01;
    for (const tile of tiles) {
      tile.material.opacity = shown;
      tile.children[0].material.opacity = shown;
    }
  });
  return tiles;
}

// a station's hull: its plating, tinted (scripts/bake-station-plates.mjs:
// the colour near white, so the tint shows; the rough picture packed as three
// reads it, red the seams' occlusion, green the roughness, blue the metal)
export function hull(T, color, { repeat = 2, metal = 0.35, which = 'plates' } = {}) {
  const orm = tiled(T[`${which}-rough`], repeat, repeat);
  return new THREE.MeshStandardMaterial({
    color,
    map: tiled(T[which], repeat, repeat),
    normalMap: tiled(T[`${which}-normal`], repeat, repeat),
    roughnessMap: orm,
    aoMap: orm,
    aoMapIntensity: 1,
    metalnessMap: orm,
    roughness: 1,
    metalness: metal,
  });
}
