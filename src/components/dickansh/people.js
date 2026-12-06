// Everyone else in the picture hall, each a person: a head of hair and a
// face, a shirt of their own colour, arms and legs that walk when they do,
// a tub of popcorn in the right hand, their name over them, and a small
// light by the name while they're talking. Who wears what comes of their id,
// so a friend looks the same from every seat and every time.
//
// createPeople() → { group, set(list), talking(names), update(dt, t, eye), dispose }
// (`eye`: where you stand, { x, z }: someone that close isn't drawn, so no one
// walks through the inside of a head)
// `list` is the room's rows ({ id, name, x, z, face, moving, y? }, in the hall's
// metres; face nought is along +x, as the site's rooms say it; y, where the
// floor they're on stands, nought if not said).

import * as THREE from 'three';
import { makeBucket } from './popcorn';

const SKIN = [0x8d5a3b, 0xa46a45, 0xb97c54, 0x7a4a2e, 0xc68d62];
const SHIRT = [0xc81e2c, 0xe8b23a, 0x1f6f5c, 0x2a4fa8, 0xf2ede2, 0x7a2f8f, 0xd9631e, 0x2d8a8a];
const LEGS = [0x1c2233, 0x3a2f28, 0x2b3a2e, 0x4a4f5c, 0x6b5a3c];
const HIP = 0.88; // where the legs hang from
const SHOULDER = 1.4;
const TOP = 1.76;

function hashOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const lathe = (points, sx, sz) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 20).scale(sx, 1, sz);
// (hung from its top, as a limb is)
const limb = (r0, r1, len) => new THREE.CylinderGeometry(r0, r1, len, 12).translate(0, -len / 2, 0);

function parts() {
  const g = {
    torso: lathe([[0.001, 0.83], [0.166, 0.83], [0.166, 0.96], [0.146, 1.08], [0.162, 1.22], [0.186, 1.35], [0.172, 1.42], [0.075, 1.465], [0.001, 1.47]], 0.7, 1.1),
    pelvis: lathe([[0.001, 0.748], [0.13, 0.752], [0.158, 0.8], [0.158, 0.93], [0.001, 0.94]], 0.72, 1.08),
    neck: new THREE.CylinderGeometry(0.044, 0.05, 0.1, 12).translate(0, 1.5, 0),
    head: new THREE.SphereGeometry(0.105, 24, 18).scale(0.96, 1.14, 0.9),
    // a cap of hair, further down the back of the head than the brow
    hair: new THREE.SphereGeometry(0.111, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.98, 1.14, 0.93).rotateZ(0.42),
    eye: new THREE.SphereGeometry(0.011, 8, 6),
    nose: new THREE.SphereGeometry(0.016, 8, 6).scale(1, 1.3, 0.8),
    tache: new THREE.BoxGeometry(0.016, 0.014, 0.07),
    ear: new THREE.SphereGeometry(0.02, 8, 6).scale(0.6, 1.2, 0.5),
    joint: new THREE.SphereGeometry(1, 12, 8),
    upper: limb(0.052, 0.044, 0.28),
    fore: limb(0.042, 0.034, 0.25),
    hand: new THREE.SphereGeometry(0.043, 10, 8).scale(0.8, 1.15, 0.6),
    thigh: limb(0.084, 0.062, 0.42),
    shin: limb(0.058, 0.044, 0.4),
    shoe: new THREE.CapsuleGeometry(0.046, 0.13, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.72, 1),
    shade: new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2),
    light: new THREE.SphereGeometry(0.035, 10, 8),
  };
  return g;
}

function shadeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function nameTexture(name) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 80;
  const g = c.getContext('2d');
  g.font = "600 40px 'Inter', system-ui, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(12,4,2,0.85)';
  g.strokeText(name, 192, 42, 360);
  g.fillStyle = '#fff3d6';
  g.fillText(name, 192, 42, 360);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a name over a figure of any kind, and the light by it while they talk:
// nameTag(name, tall) → { group, talk(on, t), dispose }
export function nameTag(name, tall = TOP) {
  const tex = nameTexture(name || 'Friend');
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const geo = new THREE.SphereGeometry(0.035, 10, 8);
  const lit = new THREE.MeshBasicMaterial({ color: 0x7dffa0, toneMapped: false });
  const group = new THREE.Group();
  const tag = new THREE.Sprite(mat);
  tag.scale.set(0.96, 0.2, 1);
  tag.position.y = tall + 0.24;
  const light = new THREE.Mesh(geo, lit);
  light.position.y = tall + 0.44;
  light.visible = false;
  group.add(tag, light);
  return {
    group,
    talk(on, t) {
      light.visible = on;
      if (on) light.scale.setScalar(1 + Math.sin(t * 9) * 0.25);
    },
    dispose() {
      for (const d of [tex, mat, geo, lit]) d.dispose();
    },
  };
}

function makePerson(g, shared, row) {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const h = hashOf(row.id);
  const cloth = (hex) => keep(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.86 }));
  const skin = keep(new THREE.MeshStandardMaterial({ color: SKIN[h % SKIN.length], roughness: 0.62 }));
  const shirt = cloth(SHIRT[(h >>> 4) % SHIRT.length]);
  const legsMat = cloth(LEGS[(h >>> 9) % LEGS.length]);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const put = (parent, geo, mat, x = 0, y = 0, z = 0, s = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (s !== 1) m.scale.setScalar(s);
    parent.add(m);
    return m;
  };

  put(body, g.torso, shirt);
  put(body, g.pelvis, legsMat);
  put(body, g.neck, skin);
  const head = new THREE.Group();
  head.position.set(0.012, 1.655, 0);
  body.add(head);
  put(head, g.head, skin);
  put(head, g.hair, shared.hair, -0.004, 0.006, 0);
  for (const s of [-1, 1]) {
    put(head, g.eye, shared.dark, 0.093, 0.012, s * 0.036);
    put(head, g.ear, skin, 0, -0.005, s * 0.096);
  }
  put(head, g.nose, skin, 0.1, -0.02, 0);
  if (h & 0x2000) put(head, g.tache, shared.hair, 0.094, -0.048, 0);

  // an arm: the shoulder, the sleeve to the elbow, the bare forearm, the hand
  const arm = (side) => {
    const top = new THREE.Group();
    top.position.set(0, SHOULDER, side * 0.212);
    body.add(top);
    put(top, g.joint, shirt, 0, 0, 0, 0.058);
    put(top, g.upper, shirt);
    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    top.add(elbow);
    put(elbow, g.joint, skin, 0, 0, 0, 0.043);
    put(elbow, g.fore, skin);
    const hand = put(elbow, g.hand, skin, 0, -0.275, 0);
    return { top, elbow, hand };
  };
  const leg = (side) => {
    const top = new THREE.Group();
    top.position.set(0, HIP, side * 0.088);
    body.add(top);
    put(top, g.thigh, legsMat);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    top.add(knee);
    put(knee, g.joint, legsMat, 0, 0, 0, 0.06);
    put(knee, g.shin, legsMat);
    put(knee, g.shoe, shared.shoe, 0.055, -0.425, 0);
    return { top, knee };
  };
  const arms = [arm(-1), arm(1)];
  const legs = [leg(-1), leg(1)];
  // the right hand holds the tub out in front
  const tub = makeBucket({ keep });
  tub.scale.setScalar(0.8);
  tub.position.set(0.02, -0.4, 0);
  tub.rotation.z = -1.5;
  arms[1].elbow.add(tub);

  const shade = put(root, g.shade, shared.shade, 0, 0.02, 0);
  shade.renderOrder = 1;
  const tag = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(nameTexture(row.name || 'Friend')), transparent: true, depthWrite: false })));
  tag.scale.set(0.96, 0.2, 1);
  tag.position.y = TOP + 0.24;
  root.add(tag);
  const light = put(root, g.light, shared.light, 0, TOP + 0.44, 0);
  light.visible = false;

  root.position.set(row.x, 0, row.z);
  root.rotation.y = row.face;
  return { root, body, head, arms, legs, light, name: row.name, to: { ...row }, walk: 0, stride: (h % 628) / 100, dispose: () => own.forEach((d) => d.dispose?.()) };
}

// a turn the short way round
const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export function createPeople() {
  const g = parts();
  const shared = {
    hair: new THREE.MeshStandardMaterial({ color: 0x17100c, roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0806, roughness: 0.3 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.6 }),
    shade: new THREE.MeshBasicMaterial({ map: shadeTexture(), transparent: true, depthWrite: false }),
    light: new THREE.MeshBasicMaterial({ color: 0x7dffa0, toneMapped: false }),
  };
  const group = new THREE.Group();
  const people = new Map();
  let loud = new Set();

  return {
    group,
    set(list) {
      const seen = new Set();
      for (const row of list ?? []) {
        if (!row || !Number.isFinite(row.x) || !Number.isFinite(row.z)) continue;
        seen.add(row.id);
        let p = people.get(row.id);
        if (p && p.name !== row.name) {
          group.remove(p.root);
          p.dispose();
          p = null;
        }
        if (!p) {
          p = makePerson(g, shared, row);
          people.set(row.id, p);
          group.add(p.root);
        }
        p.to = row;
      }
      for (const [id, p] of people) {
        if (seen.has(id)) continue;
        group.remove(p.root);
        p.dispose();
        people.delete(id);
      }
    },
    // whose light is on: the names heard just now
    talking(names) {
      loud = new Set(names ?? []);
    },
    update(dt, t, eye = null) {
      const k = 1 - Math.exp(-dt * 9);
      for (const p of people.values()) {
        const { root, to } = p;
        const far = Math.hypot(to.x - root.position.x, to.z - root.position.z);
        // (a long way off: they came in, or the room lost them a while)
        if (far > 5) root.position.set(to.x, to.y ?? 0, to.z);
        else {
          root.position.x += (to.x - root.position.x) * k;
          root.position.y += ((to.y ?? 0) - root.position.y) * k;
          root.position.z += (to.z - root.position.z) * k;
        }
        root.rotation.y = turn(root.rotation.y, to.face ?? 0, k);
        root.visible = !eye || Math.hypot(root.position.x - eye.x, root.position.z - eye.z) > 0.6;
        const going = to.moving || far > 0.25 ? 1 : 0;
        p.walk += (going - p.walk) * (1 - Math.exp(-dt * 7));
        if (p.walk > 0.02) p.stride += dt * 8.2;
        const w = p.walk;
        const still = 1 - w;
        const breath = Math.sin(t * 1.5 + p.stride);
        p.body.position.y = Math.abs(Math.sin(p.stride)) * 0.028 * w + breath * 0.003 * still;
        p.body.rotation.z = -0.05 * w; // (leant into the walk)
        p.legs.forEach((leg, i) => {
          const ph = p.stride + i * Math.PI;
          leg.top.rotation.z = Math.sin(ph) * 0.58 * w;
          // (the knee folds as the leg comes through, and is straight under the weight)
          leg.knee.rotation.z = -(0.04 + 0.95 * Math.max(0, Math.cos(ph))) * w;
        });
        // the free arm swings against its leg; the other keeps the tub level
        p.arms[0].top.rotation.z = -Math.sin(p.stride) * 0.5 * w + breath * 0.012;
        p.arms[0].top.rotation.x = -0.07;
        p.arms[0].elbow.rotation.z = 0.16 + 0.3 * w * Math.max(0, -Math.sin(p.stride));
        p.arms[1].top.rotation.z = 0.2 + Math.sin(p.stride) * 0.05 * w;
        p.arms[1].top.rotation.x = 0.07;
        p.arms[1].elbow.rotation.z = 1.3 - Math.sin(p.stride) * 0.05 * w;
        p.head.rotation.y = Math.sin(t * 0.4 + p.stride) * 0.12 * still;
        const on = loud.has(p.name);
        p.light.visible = on;
        if (on) p.light.scale.setScalar(1 + Math.sin(t * 9) * 0.25);
      }
    },
    dispose() {
      for (const p of people.values()) p.dispose();
      people.clear();
      for (const x of Object.values(g)) x.dispose();
      shared.shade.map.dispose();
      for (const m of Object.values(shared)) m.dispose();
    },
  };
}
