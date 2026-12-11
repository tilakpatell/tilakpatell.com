// A home station’s landing bay, outside (places/homeBays.js has where and
// why): the Meshy bay (scripts/meshy-home.mjs’s, in metres, grown to the
// station’s size and tinted toward its paint) hung under the station on a
// mast along its axis, its mouth lit in the station’s colour, the station’s
// name over it on a lit sign and guide lights chasing in toward it either
// side. It turns toward you as the station does, about the mast, so the
// mouth is the side you see; while a ship docks or launches it is held
// still (hold), so the mouth the ship flies through stays where it was.
//
//   buildHomeBay(p, u, { tier, load }) → { group, hold(on), face(yaw), yaw(), mouth(map), tick(t, camera) }
//     face(yaw): turned to it at once, and held (a launch out of it: homeLanding.js)
//     group: added to the station’s (p.group, unturned); yaw(): its turn about y, in the station’s
//     frame; mouth(map): its mouth in the map’s frame (homeBays.js’s mouthAt, the map group the
//     station’s parent), for the dock’s run in and its launch

import * as THREE from 'three';
import { loadGLTF } from '../../lib/three/gltfCache';
import { BAY, mouthAt } from './places/homeBays';
import { homeUrl } from './places/homeDress';

const TURN_RATE = 1.2; // the turn toward the camera, as the stations’ (stations.js’s faceCamera)
// the bay model’s front, turned to +z (Meshy put its mouth on another face), and its width in its file
const MODEL = Object.freeze({ turn: 0, w: 12 });

function signTexture(u) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(6, 9, 15, 0.92)';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = u.accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
  ctx.textAlign = 'center';
  ctx.shadowColor = u.accent;
  ctx.shadowBlur = 24;
  ctx.fillStyle = u.accent;
  ctx.font = '800 118px "Archivo Variable", Archivo, system-ui, sans-serif';
  ctx.fillText(u.sign[0], c.width / 2, 138, c.width - 60);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(240, 244, 250, 0.95)';
  ctx.font = '600 40px "Archivo Variable", Archivo, system-ui, sans-serif';
  ctx.fillText('LANDING BAY', c.width / 2, 214);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildHomeBay(p, u, { tier = 'high', load = loadGLTF } = {}) {
  const s = u.size;
  const group = new THREE.Group();
  group.name = `home-bay-${u.id}`;
  group.position.y = -BAY.drop * s;
  p.group.add(group);
  const own = [];
  const keep = (x) => (own.push(x), x);
  const glow = (colour, k = 1, more = {}) => keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), toneMapped: false, ...more }));

  // the mast, from the station’s underside down to the bay’s roof
  const mastLen = BAY.drop * s - 0.5 * s;
  const mast = new THREE.Mesh(keep(new THREE.CylinderGeometry(s * 0.035, s * 0.05, mastLen, 10)), keep(new THREE.MeshStandardMaterial({ color: u.palette.dark, metalness: 0.6, roughness: 0.45 })));
  mast.position.y = -0.5 * s - mastLen / 2;
  p.group.add(mast);

  // the bay, its model when it comes, a plain hull meanwhile
  const w = BAY.w * s;
  const hull = new THREE.Group();
  group.add(hull);
  const stand = new THREE.Mesh(keep(new THREE.BoxGeometry(w, w * 0.6, w * 0.7)), keep(new THREE.MeshStandardMaterial({ color: u.palette.base, metalness: 0.5, roughness: 0.5 })));
  hull.add(stand);
  load(homeUrl('bay', tier)).then((gltf) => {
    if (!gltf || !group.parent) return;
    const model = gltf.scene.clone(true);
    const k = w / MODEL.w;
    model.scale.setScalar(k);
    model.rotation.y = MODEL.turn;
    // (its foot at the bay’s middle: the model stands on y = 0)
    const box = new THREE.Box3().setFromObject(model);
    model.position.y = -(box.min.y + box.max.y) / 2;
    const tint = new THREE.Color(u.palette.base).lerp(new THREE.Color('#ffffff'), 0.55);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.color?.multiply(tint);
      keep(o.material);
    });
    hull.remove(stand);
    hull.add(model);
  });

  // the mouth, lit: a haze in the station’s colour, brightest a little under its middle
  const r = BAY.r * s;
  const mouthTex = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 74, 4, 64, 70, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return keep(new THREE.CanvasTexture(c));
  })();
  const mouth = new THREE.Mesh(keep(new THREE.PlaneGeometry(r * 3.2, r * 2.1)), glow(u.accent, 1.4, { map: mouthTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mouth.position.set(0, 0, BAY.depth * s);
  mouth.renderOrder = -1;
  group.add(mouth);

  // the sign over the mouth
  const tex = signTexture(u);
  if (tex) {
    keep(tex);
    const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(w * 0.7, w * 0.175)), keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
    sign.position.set(0, r * 1.5, BAY.depth * s + 0.05 * s);
    group.add(sign);
  }

  // guide lights either side of the mouth, chasing in
  const n = 5;
  const dots = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(s * 0.012, 8, 6)), glow(u.accent, 2.2), n * 2);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++)
    for (const side of [-1, 1]) {
      m4.makeTranslation(side * r * 1.75, -r * 0.6, BAY.depth * s + (n - i) * r * 0.55);
      dots.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m4);
    }
  dots.instanceMatrix.needsUpdate = true;
  group.add(dots);
  const lit = new THREE.Color(u.accent).multiplyScalar(2.4);
  const dim = new THREE.Color(u.accent).multiplyScalar(0.25);

  let held = false;
  let last = null;
  let chase = -1;
  const at = new THREE.Vector3();
  return {
    group,
    hold(on) {
      held = Boolean(on);
    },
    face(yaw) {
      group.rotation.y = yaw;
      held = true;
    },
    yaw: () => group.rotation.y,
    // its mouth where the map draws it (the station’s group in the map’s frame, unturned)
    mouth() {
      const [x, y, z] = p.group.position.toArray();
      return mouthAt([x, y, z], s, group.rotation.y);
    },
    tick(t, camera) {
      // the chase: one pair lit at a time, in toward the mouth (written only as it moves on)
      const k = Math.floor(t * 4) % n;
      if (k !== chase) {
        chase = k;
        for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) dots.setColorAt(i * 2 + j, i === k ? lit : dim);
        dots.instanceColor.needsUpdate = true;
      }
      if (held || !camera || !p.group.parent) return;
      camera.getWorldPosition(at);
      p.group.worldToLocal(at);
      const want = Math.atan2(at.x, at.z);
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      const d = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += d * Math.min(1, dt * TURN_RATE || 1);
    },
    dispose() {
      group.removeFromParent();
      mast.removeFromParent();
      for (const x of own) x.dispose?.();
      dots.dispose();
    },
  };
}
