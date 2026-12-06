// His title (./names.js's `king`, read as the plate is painted, after the
// world has opened), on a gold-edged plate floating over his head
// wherever he goes (the carpet, the dais), and a crown on the head itself,
// set on his skeleton's top-of-the-head bone once ./herofigure.js has him
// in, so it stays on through every walk and dance. It sits on his hair, not
// the bone (the hair stands some 5 cm over it and is wider than a bare head):
// the hair's top is measured from his skin as he stands, and the crown made
// to go round it.
//
// crownHero(figure) → { label, crown, dispose }
//   figure: ./herofigure.js's ({ group, ready })
// hairOf(group, bone) → { at, r } | null: where on the hair a crown sits (in
//   the figure's frame) and its radius
// paintPlate(name, kicker) → a texture: the plate itself

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './herokit';
import { nameOf } from './names';

const KICKER = 'His Majesty · హీరో';
const OVER = 2.32; // metres up from his feet: the plate's middle
const PLATE = { w: 1024, h: 288 };
const TELUGU = "'Noto Sans Telugu', 'Kohinoor Telugu', 'Telugu Sangam MN', 'Nirmala UI', Gautami, 'Lohit Telugu', sans-serif"; // (./signs.js's)

// the plate: a crown, the kicker, the title in gold on maroon velvet
export function paintPlate(name = nameOf('king'), kicker = KICKER) {
  return paint(PLATE.w, PLATE.h, (g, w, h) => {
    const r = 54;
    const edge = (inset) => {
      g.beginPath();
      g.roundRect(inset, inset + 34, w - inset * 2, h - inset * 2 - 34, r - inset);
    };
    // the velvet, its gold edge and a fine inner line
    const velvet = g.createLinearGradient(0, 34, 0, h);
    velvet.addColorStop(0, '#7a0a24');
    velvet.addColorStop(1, '#2a0310');
    edge(6);
    g.fillStyle = velvet;
    g.fill();
    const gold = g.createLinearGradient(0, 0, 0, h);
    gold.addColorStop(0, '#fff1b8');
    gold.addColorStop(0.45, '#f2c25a');
    gold.addColorStop(1, '#a8701e');
    g.lineWidth = 10;
    g.strokeStyle = gold;
    g.stroke();
    edge(20);
    g.lineWidth = 2;
    g.strokeStyle = 'rgb(255 217 138 / 0.55)';
    g.stroke();
    // the crown on the plate's top edge
    const cx = w / 2;
    g.beginPath();
    g.moveTo(cx - 70, 74);
    g.lineTo(cx - 80, 14);
    g.lineTo(cx - 38, 46);
    g.lineTo(cx, 2);
    g.lineTo(cx + 38, 46);
    g.lineTo(cx + 80, 14);
    g.lineTo(cx + 70, 74);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#7a4a10';
    g.stroke();
    for (const [x, y, c] of [
      [cx, 50, '#e0115f'],
      [cx - 44, 58, '#2fb8ff'],
      [cx + 44, 58, '#2fb8ff'],
    ]) {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fillStyle = c;
      g.fill();
    }
    // the kicker and the title
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd98a';
    g.font = `600 34px Cinzel, ${TELUGU}`;
    g.fillText(kicker.toUpperCase(), cx, 122);
    g.font = '700 92px Cinzel, Georgia, serif';
    g.shadowColor = 'rgb(255 190 80 / 0.7)';
    g.shadowBlur = 18;
    g.fillStyle = gold;
    g.fillText(name.toUpperCase(), cx, 202, w - 110);
    g.shadowBlur = 0;
  });
}

// a king's crown a head wide: a gold band set with jewels, a ring of points
// edge to edge round its top with a pearl on each, a red velvet cap filling it
// (over his hair), two gold arches crossing over the cap, an orb and a cross
// on top; R its radius, its middle the band's
function makeCrown(R = 0.105) {
  const crown = new THREE.Group();
  crown.name = 'crown';
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.26, emissive: 0x3a2400, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const ruby = new THREE.MeshStandardMaterial({ color: 0xe0115f, metalness: 0.2, roughness: 0.15, emissive: 0x500020, emissiveIntensity: 0.8 });
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x2f8cff, metalness: 0.2, roughness: 0.15, emissive: 0x001a50, emissiveIntensity: 0.8 });
  const pearl = new THREE.MeshStandardMaterial({ color: 0xfff6e6, metalness: 0.1, roughness: 0.3, emissive: 0x302820, emissiveIntensity: 0.5 });
  const velvet = new THREE.MeshStandardMaterial({ color: 0x9a0d2a, roughness: 0.9, emissive: 0x2a0008, emissiveIntensity: 0.5 });
  const BAND = 0.055;
  // (each piece put in place, then all of one material made one mesh: five draws)
  const parts = new Map();
  const add = (geo, mat, x = 0, y = 0, z = 0) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push({ geo, o });
    return o;
  };
  // the band, its two rims
  add(new THREE.CylinderGeometry(R, R, BAND, 40, 1, true), gold);
  const rim = new THREE.TorusGeometry(R, 0.007, 6, 48).rotateX(Math.PI / 2);
  add(rim, gold, 0, -BAND / 2);
  add(rim, gold, 0, BAND / 2);
  // the points: flat, a side of an octagon wide, so they meet at their feet
  const N = 8;
  const half = R * Math.sin(Math.PI / N);
  const tall = 0.065;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.quadraticCurveTo(-half * 0.35, tall * 0.35, 0, tall);
  shape.quadraticCurveTo(half * 0.35, tall * 0.35, half, 0);
  shape.closePath();
  const point = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false }).translate(0, 0, -0.0025);
  const bead = new THREE.SphereGeometry(0.009, 10, 8);
  const stone = new THREE.SphereGeometry(0.012, 12, 10).scale(1, 1, 0.6);
  const out = R * Math.cos(Math.PI / N);
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const p = add(point, gold, Math.sin(t) * out, BAND / 2, Math.cos(t) * out);
    p.rotation.y = t;
    add(bead, pearl, Math.sin(t) * out, BAND / 2 + tall + 0.006, Math.cos(t) * out);
    // a stone on the band under each point, and between them, rubies and sapphires by turns
    const g = add(stone, i % 2 ? sapphire : ruby, Math.sin(t) * (R + 0.003), 0, Math.cos(t) * (R + 0.003));
    g.rotation.y = t;
  }
  // the velvet cap over his hair, and the arches over it
  const capH = R * 0.75;
  add(new THREE.SphereGeometry(R * 0.97, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, capH / R, 1), velvet, 0, -BAND / 4);
  const arch = new THREE.TorusGeometry(R * 0.985, 0.008, 6, 28, Math.PI).scale(1, (capH + 0.012) / R, 1);
  add(arch, gold, 0, -BAND / 4);
  add(arch, gold, 0, -BAND / 4).rotation.y = Math.PI / 2;
  // the orb and the cross on top
  const top = -BAND / 4 + capH + 0.012;
  add(new THREE.SphereGeometry(0.016, 14, 10), gold, 0, top + 0.012);
  add(new THREE.BoxGeometry(0.008, 0.04, 0.008), gold, 0, top + 0.044);
  add(new THREE.BoxGeometry(0.026, 0.008, 0.008), gold, 0, top + 0.05);
  // the ruby in front, bigger
  add(new THREE.SphereGeometry(0.019, 14, 12).scale(1, 1.15, 0.6), ruby, 0, 0, R + 0.006);
  for (const [mat, list] of parts) {
    const geos = list.map(({ geo, o }) => {
      o.updateMatrix();
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(o.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    for (const g of geos) g.dispose();
    mesh.castShadow = true;
    crown.add(mesh);
  }
  for (const { geo } of [...parts.values()].flat()) geo.dispose();
  return crown;
}

export function crownHero(figure) {
  let map = paintPlate();
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  label.name = 'hero-label';
  label.scale.set(1.9, (1.9 * PLATE.h) / PLATE.w, 1);
  label.position.y = OVER;
  label.renderOrder = 5;
  figure.group.add(label);

  let crown = makeCrown();
  let gone = false;
  // (painted again once the title's face is in, if it wasn't)
  Promise.all([document.fonts?.load('700 92px Cinzel'), document.fonts?.load(`600 34px ${TELUGU}`, 'హీరో')]).then(() => {
    if (gone) return;
    const old = map;
    map = paintPlate();
    label.material.map = map;
    label.material.needsUpdate = true;
    old.dispose();
  }, () => {});
  figure.ready.then((ok) => {
    if (!ok || gone) return;
    const top = figure.group.getObjectByName('head_end') ?? figure.group.getObjectByName('Head');
    if (!top) return;
    figure.group.updateMatrixWorld(true);
    // sat on his hair, not the bone: the hair stands well above it and is a head and more wide
    const hair = hairOf(figure.group, top);
    if (hair) {
      disposeCrown(crown);
      crown = makeCrown(hair.r);
    }
    const s = top.getWorldScale(new THREE.Vector3()).x || 1;
    const turn = top.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(figure.group.getWorldQuaternion(new THREE.Quaternion()));
    crown.quaternion.copy(turn);
    crown.scale.setScalar(1 / s);
    top.add(crown);
    if (hair) crown.position.copy(top.worldToLocal(figure.group.localToWorld(hair.at.clone())));
    else crown.position.copy(new THREE.Vector3(0, -0.02, -0.01).applyQuaternion(turn).divideScalar(s));
    // (tipped back a touch, as a crown sits)
    crown.rotateX(-0.08);
    // and the plate over the crown
    const peak = crown.getWorldPosition(new THREE.Vector3()).y - figure.group.getWorldPosition(new THREE.Vector3()).y;
    label.position.y = Math.max(OVER, peak + 0.38);
  });

  return {
    label,
    get crown() {
      return crown;
    },
    dispose() {
      gone = true;
      disposeCrown(crown);
      label.removeFromParent();
      map.dispose();
      label.material.dispose();
    },
  };
}

function disposeCrown(crown) {
  crown.removeFromParent();
  const seen = new Set();
  crown.traverse((o) => {
    if (!o.isMesh) return;
    for (const x of [o.geometry, o.material]) if (!seen.has(x)) seen.add(x) && x.dispose();
  });
}

// The top of his hair, from his skin as it stands (each vertex through its
// bones): where a crown sits on it and how wide it must be to go round it, in
// the figure's own frame. Only what's near the head bone counts (not a hand
// raised over it). Null if nothing's found.
const RIM = 0.06; // m under the hair's top: where the band's middle sits
export function hairOf(group, bone) {
  const head = group.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  const pts = [];
  const p = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      o.getVertexPosition(i, p);
      group.worldToLocal(p.applyMatrix4(o.matrixWorld));
      if (p.y > head.y - 0.25 && Math.hypot(p.x - head.x, p.z - head.z) < 0.22) pts.push(p.clone());
    }
  });
  if (!pts.length) return null;
  let y = -Infinity;
  for (const q of pts) y = Math.max(y, q.y);
  const band = pts.filter((q) => Math.abs(q.y - (y - RIM)) < 0.015);
  if (band.length < 8) return null;
  const box = new THREE.Box3().setFromPoints(band);
  const at = box.getCenter(new THREE.Vector3());
  at.y = y - RIM + 0.012;
  const r = THREE.MathUtils.clamp(Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.006, 0.1, 0.16);
  return { at, r };
}
