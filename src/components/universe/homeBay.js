// A home station’s landing bay, outside (places/homeBays.js has where and
// why): the Meshy bay (scripts/meshy-home.mjs’s, in metres, grown to the
// station’s size and tinted toward its paint) hung under the station on a
// mast along its axis, its mouth lit in the station’s colour, the station’s
// name over it on a lit sign and guide lights chasing in toward it either
// side. It turns toward you as the station does, about the mast, so the
// mouth is the side you see, but only from further off than NEAR of its
// widths: flown up to and into, it stays where it is; while a ship docks or
// launches it is held still (hold), so the mouth the ship flies through
// stays where it was.
//
// Its tunnel is lit as a hangar is, not washed in the station’s colour: two
// white strips down its roof, a pool of their light on its floor, lamps in
// the station’s colour along the floor’s edges and round the mouth, light
// slits on the back wall, and across the mouth the faint shimmer of the
// field that holds the air in. Two blast doors (scripts/meshy-home.mjs’s
// door) shut over it from the roof and the floor, and two warning lamps
// (its beacon) either side of it go round, when the dock says (film): the
// bay shut on a ship come in and let out round one going (dockStates.js’s
// seal and vent). All of it in the model’s own measure (TUNNEL), drawn only
// within FAR of its widths, the lights one merged mesh.
//
// A station with its own hangar (homeBays.js's ownBay: Projects) has its hull here instead (homeHull.js).
//
//   buildHomeBay(p, u, { tier, load, renderer, prepare }) → { group, hold(on), face(yaw), yaw(), mouth(map), film(bay, t),
//     tick(t, camera) }
//     face(yaw): turned to it at once, and held (a launch out of it: homeLanding.js)
//     group: added to the station’s (p.group, unturned); yaw(): its turn about y, in the station’s
//     frame; mouth(map): its mouth in the map’s frame (homeBays.js’s mouthAt, the map group the
//     station’s parent), for the dock’s run in and its launch
//     film(bay, t): dockStates.js’s bayAt ({ shut, alarm, air }) or null (open, the lamps still), t in
//     seconds (the lamps’ turn)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadGLTF } from '../../lib/three/gltfCache';
import { BAY, mouthAt, ownBay } from './places/homeBays';
import { buildHomeHull } from './homeHull';
import { homeUrl } from './places/homeDress';

const TURN_RATE = 1.2; // the turn toward the camera, as the stations’ (stations.js’s faceCamera)
// the bay model’s front, turned to +z (Meshy put its mouth on the file’s −x face: measured by rays in from
// each side, only that one runs on through it), and its width in its file
const MODEL = Object.freeze({ turn: Math.PI / 2, w: 12 });
// the tunnel through it, in its file before it's turned and grown (measured by rays in from the mouth): its
// floor and roof, half its width, and its front and back along the way in (the file's −x, the bay's +z)
const TUNNEL = Object.freeze({ floor: 1.6, roof: 6.67, half: 4.1, front: 5.68, back: -4.5 });
const NEAR = 1.7; // bay widths: nearer than this it doesn't turn to face the camera
const FAR = 9; // bay widths: further than this its tunnel's lights, its field, its doors and lamps aren't drawn
const WHITE = '#eef4ff'; // the hangar's own light
const AMBER = '#ffad33';
const FIELD = 0.2; // (the mouth's air field: a shimmer you see the bay through, not a wash) // the warning lamps'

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

export function buildHomeBay(p, u, { tier = 'high', load = loadGLTF, renderer = null, prepare = null } = {}) {
  // (a station that lands its ships in its own hangar hangs that hangar's hull here instead: homeHull.js)
  const ownHull = ownBay(u.id);
  if (ownHull) return buildHomeHull(p, u, ownHull, { tier, renderer, prepare }); // (its surfaces sent to the chip and its programs compiled ahead)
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
  let gone = false;
  load(homeUrl('bay', tier)).then((gltf) => {
    if (!gltf || gone || !group.parent) return;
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
    const show = () => {
      if (gone || !group.parent) return;
      hull.remove(stand);
      hull.add(model);
      // (the sign and the guide lights out on the model’s own front, not inside its frame)
      front(box.max.z);
      // (and its tunnel lit, the doors and the lamps hung, in the model’s own measure)
      fit(k, model.position.y);
    };
    if (prepare) Promise.resolve(prepare(model)).then(show, show);
    else show();
  });

  // a soft round spot, white: the light's pool on the floor, the lamps' glow
  const r = BAY.r * s;
  const spot = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return keep(new THREE.CanvasTexture(c));
  })();
  // the field across the mouth: fine bands, scrolled slowly, fading toward its edges
  const bands = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 256; y++) {
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin((y / 256) * Math.PI * 2 * 9)) ** 6;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.fillRect(0, y, 64, 1);
    }
    const edge = ctx.createLinearGradient(0, 0, 64, 0);
    edge.addColorStop(0, 'rgba(0,0,0,1)');
    edge.addColorStop(0.2, 'rgba(0,0,0,0)');
    edge.addColorStop(0.8, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 64, 256);
    const t = keep(new THREE.CanvasTexture(c));
    t.wrapT = THREE.RepeatWrapping;
    return t;
  })();

  // the tunnel's dressing, made once the model has come (in its measure): drawn only near
  const dress = new THREE.Group();
  dress.visible = false;
  group.add(dress);
  const fieldMat = glow(new THREE.Color(u.accent).lerp(new THREE.Color('#a8d8ff'), 0.7), 0.5, { map: bands, transparent: true, opacity: FIELD, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // (the strips' light on the floor: even across it and soft at its edges. Laid with the lamps' spot it had that
  // spot's hot middle, and a camera low on the deck beside a ship saw it edge on, a white glare over the floor)
  const wash = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.36)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return keep(new THREE.CanvasTexture(c));
  })();
  const poolMat = glow(WHITE, 0.22, { map: wash, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool0 = poolMat.color.clone();
  const poolAlarm = new THREE.Color(AMBER).multiplyScalar(0.26);
  let tunnel = null; // { x, y0, y1, z0, z1 } in the bay's frame, once the model's come
  const fit = (k, oy) => {
    const T = { x: TUNNEL.half * k, y0: TUNNEL.floor * k + oy, y1: TUNNEL.roof * k + oy, z0: TUNNEL.back * k, z1: TUNNEL.front * k };
    tunnel = T;
    const mid = (T.y0 + T.y1) / 2;
    const tall = T.y1 - T.y0;
    const deep = T.z1 - T.z0;
    // (the lights, one mesh: each piece a box in its own colour)
    const parts = [];
    const bar = (sx, sy, sz, x, y, z, colour, kk) => {
      const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
      const c = new THREE.Color(colour).multiplyScalar(kk);
      const n = g.attributes.position.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      parts.push(g);
    };
    for (const side of [-1, 1]) bar(0.3 * k, 0.05 * k, deep - 1.4 * k, side * 1.9 * k, T.y1 - 0.04 * k, (T.z0 + T.z1) / 2 - 0.2 * k, WHITE, 2.4);
    for (let z = T.z0 + 0.8 * k; z < T.z1 - 0.3 * k; z += 1.3 * k) for (const side of [-1, 1]) bar(0.09 * k, 0.03 * k, 0.09 * k, side * (T.x - 0.35 * k), T.y0 + 0.02 * k, z, u.accent, 1.25); // (small: at 0.22 each bloomed to a glare larger than a ship lying by it)
    for (const y of [mid + 0.9 * k, mid + 0.45 * k, mid]) bar(T.x * 0.8, 0.05 * k, 0.04 * k, 0, y, T.z0 + 0.05 * k, new THREE.Color('#cfdcf2').lerp(new THREE.Color(u.accent), 0.35), 0.5);
    const lip = 0.07 * k;
    bar(2 * T.x + 0.3 * k, lip, lip, 0, T.y1 + 0.12 * k, T.z1 + 0.03 * k, u.accent, 1.3);
    bar(2 * T.x + 0.3 * k, lip, lip, 0, T.y0 - 0.12 * k, T.z1 + 0.03 * k, u.accent, 1.3);
    for (const side of [-1, 1]) bar(lip, tall + 0.3 * k, lip, side * (T.x + 0.12 * k), mid, T.z1 + 0.03 * k, u.accent, 1.3);
    const lights = new THREE.Mesh(keep(mergeGeometries(parts)), keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
    for (const g of parts) g.dispose();
    lights.name = 'home-bay-lights';
    dress.add(lights);
    // (the strips' light on the floor)
    const pool = new THREE.Mesh(keep(new THREE.PlaneGeometry(2 * T.x * 0.9, deep * 0.9)), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, T.y0 + 0.02 * k, (T.z0 + T.z1) / 2);
    pool.renderOrder = 1;
    dress.add(pool);
    // (the field that holds the air in, across the mouth)
    const field = new THREE.Mesh(keep(new THREE.PlaneGeometry(2 * T.x, tall)), fieldMat);
    field.position.set(0, mid, T.z1 - 0.1 * k);
    field.renderOrder = 2;
    dress.add(field);
    doors.position.set(0, 0, T.z1 - 0.45 * k);
    lamps.position.set(0, 0, T.z1 + 0.12 * k);
    prepare?.(dress);
  };

  // the doors and the lamps: their models fetched once the bay's near (a ship coming in can't miss them)
  const doors = new THREE.Group();
  const lamps = new THREE.Group();
  dress.add(doors, lamps);
  const leaves = []; // the doors’ leaves: { pivot, y, sign, half }, slid vertically as they shut
  const beacons = []; // { halo, mat }
  let pieces = false;
  const fetchPieces = () => {
    if (pieces) return;
    pieces = true;
    load(homeUrl('door', tier)).then((gltf) => {
      if (!gltf || gone || !group.parent || !tunnel) return;
      const T = tunnel;
      const one = gltf.scene;
      const box = new THREE.Box3().setFromObject(one);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const half = ((T.y1 - T.y0) / 2) * 1.05;
      const made = [];
      for (const [y, down] of [
        [T.y1, true],
        [T.y0, false],
      ]) {
        const pivot = new THREE.Group();
        const sign = down ? 1 : -1;
        pivot.position.y = y + sign * half;
        const leaf = one.clone(true);
        // (its width the mouth’s, its height half the mouth’s, its stripes at the edge that meets the other)
        const wide = (2 * T.x * 1.04) / size.x;
        leaf.scale.set(wide, half / size.y, wide * 0.6);
        leaf.position.set(-centre.x * leaf.scale.x, (down ? -half / 2 : half / 2) - centre.y * leaf.scale.y, -centre.z * leaf.scale.z);
        if (!down) {
          leaf.rotation.z = Math.PI;
          leaf.position.x = -leaf.position.x;
          leaf.position.y = half / 2 + centre.y * leaf.scale.y;
        }
        pivot.add(leaf);
        pivot.visible = false;
        made.push({ pivot, y, sign, half });
      }
      const mount = () => {
        if (gone || !group.parent || !tunnel) return;
        for (const l of made) {
          doors.add(l.pivot);
          leaves.push(l);
        }
        apply();
      };
      if (prepare) Promise.all(made.map((l) => Promise.resolve(prepare(l.pivot)))).then(mount, mount);
      else mount();
    });
    load(homeUrl('beacon', tier)).then((gltf) => {
      if (!gltf || gone || !group.parent || !tunnel) return;
      const T = tunnel;
      const one = gltf.scene;
      const box = new THREE.Box3().setFromObject(one);
      const h = box.max.y - box.min.y || 1;
      const k = (0.62 * (T.y1 - T.y0)) / 4.7 / h;
      const made = [];
      for (const side of [-1, 1]) {
        const b = one.clone(true);
        b.scale.setScalar(k);
        b.position.set(side * (T.x + 0.55 * k * h), T.y1 - 0.1 * k * h - box.min.y * k, 0);
        b.rotation.y = side * -0.35;
        let mat = null;
        b.traverse((o) => {
          if (!o.isMesh) return;
          o.material = keep(o.material.clone());
          o.material.emissive = new THREE.Color(AMBER);
          o.material.emissiveMap = o.material.map ?? null;
          o.material.emissiveIntensity = 0;
          mat = o.material;
        });
        const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: spot, color: new THREE.Color(AMBER).multiplyScalar(2.2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
        halo.scale.setScalar(h * k * 3.2);
        halo.position.set(b.position.x, b.position.y + h * k * 0.62, 0.2 * h * k);
        made.push({ b, halo, mat, side });
      }
      const mount = () => {
        if (gone || !group.parent || !tunnel) return;
        for (const m of made) {
          lamps.add(m.b, m.halo);
          beacons.push({ halo: m.halo, mat: m.mat, side: m.side });
        }
        apply();
      };
      if (prepare) Promise.all(made.map((m) => Promise.resolve(prepare(m.b)))).then(mount, mount);
      else mount();
    });
  };

  // the dock's say: the doors, the lamps (dockStates.js's bayAt)
  let film = null;
  let filmT = 0;
  const apply = () => {
    const shut = film?.shut ?? 0;
    for (const leaf of leaves) {
      leaf.pivot.position.y = leaf.y + leaf.sign * (1 - shut) * leaf.half;
      leaf.pivot.visible = shut > 0.002;
    }
    fieldMat.opacity = FIELD * (1 - shut);
    // (a turning lamp: a flash as its mirror comes round, the two half a turn apart)
    let flash = 0;
    for (const b of beacons) {
      const f = film?.alarm ? Math.max(0, Math.cos(filmT * Math.PI * 2 * 1.1 + (b.side > 0 ? Math.PI : 0))) ** 3 : 0;
      b.halo.material.opacity = f;
      if (b.mat) b.mat.emissiveIntensity = film?.alarm ? 0.35 + 1.6 * f : 0;
      flash = Math.max(flash, f);
    }
    // (the floor takes the lamps' flash as they come round, and is white between: held part amber it was an orange
    // haze over the whole bay for as long as the alarm went)
    poolMat.color.copy(pool0).lerp(poolAlarm, film?.alarm ? 0.45 * flash : 0);
  };

  // the sign over the mouth
  const tex = signTexture(u);
  const sign = tex ? new THREE.Mesh(keep(new THREE.PlaneGeometry(w * 0.7, w * 0.175)), keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))) : null;
  if (sign) keep(tex), group.add(sign);

  // guide lights either side of the mouth, chasing in
  const n = 5;
  // (lamps, not globes: at twice this they were each as big as the ship that flies in between them)
  const dots = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(s * 0.006, 8, 6)), glow(u.accent, 2.2), n * 2);
  const m4 = new THREE.Matrix4();
  group.add(dots);
  // where the bay’s front face is, out from its middle: the plain hull’s, then the model’s once it has come
  const front = (z) => {
    sign?.position.set(0, r * 1.5, z + 0.02 * s);
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        m4.makeTranslation(side * r * 1.75, -r * 0.6, z + (n - i) * r * 0.55);
        dots.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m4);
      }
    dots.instanceMatrix.needsUpdate = true;
  };
  front(w * 0.35);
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
    film(bay, t = 0) {
      film = bay ?? null;
      filmT = t;
      if (film) fetchPieces();
      apply();
    },
    tick(t, camera) {
      // the chase: one pair lit at a time, in toward the mouth (written only as it moves on)
      const k = Math.floor(t * 4) % n;
      if (k !== chase) {
        chase = k;
        for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) dots.setColorAt(i * 2 + j, i === k ? lit : dim);
        dots.instanceColor.needsUpdate = true;
      }
      if (bands) bands.offset.y = (t * 0.06) % 1;
      if (!camera || !p.group.parent) return;
      camera.getWorldPosition(at);
      p.group.worldToLocal(at);
      // (near, the tunnel's lights and the rest drawn, and the doors and lamps fetched; nearer, it stays where it is)
      const far = Math.hypot(at.x, at.y - group.position.y, at.z) / w;
      dress.visible = Boolean(tunnel) && (far < FAR || Boolean(film));
      if (dress.visible) fetchPieces();
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      if (held || far < NEAR) return;
      const want = Math.atan2(at.x, at.z);
      const d = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += d * (dt > 0 ? 1 - Math.exp(-TURN_RATE * dt) : 0);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      mast.removeFromParent();
      for (const x of own) x.dispose?.();
      dots.dispose();
    },
  };
}
