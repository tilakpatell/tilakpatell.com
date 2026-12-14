// The Terminal’s own scene: what moves and what is built in code in the core
// (home/terminal.js lays the rooms; homeDress.js finds this by its name).
//
//   the hall     the hot aisles shut in under amber glass, the cold aisles’ strips along the racks’
//                feet, vents down them, cable trays overhead with the data running along them to the
//                core
//   the core     the well’s shaft going down out of sight, the data core up the middle of it (its
//                inner light scrolling, a sheath, rings turning, a pulse falling down it into the
//                well), rails round the well, the bridge and the platform, motes rising, consoles
//                and pipes round the wall, conduits across the deck
//   the den      a bank of small scopes either side of the big screen, drawn as you watch; the
//                operators’ consoles and lamps
//   the plant    six chillers, a fan turning on each, fans in the walls, pipe runs overhead, cold
//                air rising
//
// The kit pieces are scripts/home-terminal-kit.mjs’s (Quaternius’s MegaKit, CC0), every still one
// merged into one mesh a room a material, so a room is a handful of draws. No light is added (a light
// more makes every material again: the light is places/homeLights.js’s to bring): what glows is unlit,
// and the core’s pulse is its glow’s; its `lit()` says the core’s power and where its pulse is, which
// terminal.js’s rows make real light of (red to green, the pulse down the column). The core turns faster and beats quicker the nearer you stand.
//
//   kitUrl(tier) → the kit’s file for a quality level
//   createScene(tools) → { ready, update(dt, me), use(spot), offers(spot), dispose() }   (homeDress.js’s
//     contract; its three breakers, the things to do, are home/terminalBreakers.js’s)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { partsOf } from '../insideDress';
import { AISLES, CORE, DEN, MADE, PLANT, coreLook, coreRing, coreToward } from './terminal';
import { createBreakers } from './terminalBreakers';
import { rainMaterial, rainSheet, setRain } from './terminalRainMat';

export const kitUrl = (tier = 'high') => `/models/universe/home/terminal/kit${tier === 'low' ? 'lo' : ''}.glb`;
const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
export const madeUrl = (piece, tier = 'high') => `/models/universe/home/terminal/${piece}${CUTS[tier] ?? ''}.glb`;

// A Meshy piece (terminal.js’s MADE) stood at each of `at` ([x, z, yaw]): scaled to its footprint, on its foot,
// its middle over the point, one instanced draw a mesh of it. Returns its height and the middle of its top (the
// chillers’ fan rings), metres, in its own frame, or null where there is no model.
function standMade(scene, fit, at, room, { inRoom, keep, name }) {
  if (!scene || !at.length) return null;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const k = Math.min(fit.w / size.x, (fit.d ?? fit.w) / size.z);
  const base = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
  // (the middle of its top: the vertices in its highest tenth)
  const top = { x: 0, z: 0, n: 0 };
  const v = new THREE.Vector3();
  const place = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const local = base.clone().multiply(o.matrixWorld);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 7) {
      v.fromBufferAttribute(pos, i).applyMatrix4(local);
      if (v.y > size.y * k * 0.9) (top.x += v.x), (top.z += v.z), top.n++;
    }
    const im = new THREE.InstancedMesh(o.geometry, keep(o.material), at.length);
    keep(o.geometry);
    im.name = `terminal-${room}-${name}`;
    at.forEach(([x, z, yaw], i) => im.setMatrixAt(i, place.compose(v.set(x, 0, z), q.setFromAxisAngle(UP, yaw), one).multiply(local)));
    im.instanceMatrix.needsUpdate = true;
    inRoom(room, im);
  });
  return { h: size.y * k, top: top.n ? [top.x / top.n, top.z / top.n] : [0, 0] };
}

const GREEN = new THREE.Color('#39ff6a');
const AMBER = new THREE.Color('#ffb347');
const CYAN = new THREE.Color('#5fd8ff');
const RED = new THREE.Color('#ff2a1f');
const ALARM_UP = GREEN.clone().multiplyScalar(0.55); // (the strips once the core is up)
const HALO_DOWN = new THREE.Color(0.5, 0.05, 0.03);
const HALO_UP = new THREE.Color(0.3, 1.1, 0.5);
const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const TRAYS = Object.freeze([-5.9, 0, 5.9]); // the hall’s cable trays, down it

// a canvas drawn once (or again and again), as a texture; blank where there is no canvas to draw on
function canvasTexture(w, h, draw, { repeat = false, srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext?.('2d') ?? null;
  if (ctx) draw(ctx, w, h);
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return Object.assign(t, { userData: { ctx } });
}

// a geometry with a position, a normal and a uv in floats and an index, whatever it came with
function plain(g) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.attributes[name];
    const size = name === 'uv' ? 2 : 3;
    const arr = new Float32Array(g.attributes.position.count * size);
    if (a) for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) arr[i * size + k] = a.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return out;
}

// a box with one colour on every corner (for the glow’s merged meshes)
function tinted(w, h, d, x, y, z, colour, k = 1) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([colour.r * k, colour.g * k, colour.b * k], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// a strip on the floor from a to b, its u running along it in metres (the flow’s dashes run down it)
function strip(ax, az, bx, bz, y, wide, colour) {
  const l = Math.hypot(bx - ax, bz - az) || 1;
  const [nx, nz] = [(-(bz - az) / l) * (wide / 2), ((bx - ax) / l) * (wide / 2)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ax - nx, y, az - nz, ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, l / 3, 1, l / 3, 0]), 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [colour.r, colour.g, colour.b]).flat()), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

const merged = (list) => {
  const g = mergeGeometries(list, false);
  for (const x of list) x.dispose();
  return g;
};

export function createScene({ tier = 'high', plan, things, inRoom, keep, load, shows, doing }) {
  const low = tier === 'low';
  const box = Object.fromEntries(plan.rooms.map((r) => [r.id, { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - (r.round ? r.w : r.d) / 2, z1: r.z + (r.round ? r.w : r.d) / 2, h: r.h, x: r.x, z: r.z }]));
  const { hall: H, core: C, den: D, plant: P } = box;
  let gone = false;

  // ── the materials every room shares ──
  const glow = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const glass = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide }));
  const steel = keep(new THREE.MeshStandardMaterial({ color: '#1c2228', roughness: 0.5, metalness: 0.6 }));
  // the flow: a dash with a bright head, run along every strip
  const flowMap = keep(
    canvasTexture(
      128,
      8,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.05)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
        g.addColorStop(0.9, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0.05)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      { repeat: true },
    ),
  );
  const flow = keep(new THREE.MeshBasicMaterial({ map: flowMap, vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const soft = keep(
    canvasTexture(64, 64, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    }),
  );

  const mesh = (room, geometry, material, name, order = 0) => {
    const m = new THREE.Mesh(keep(geometry), material);
    m.name = name;
    m.renderOrder = order;
    m.matrixAutoUpdate = false;
    return inRoom(room, m);
  };
  const lists = (room) => ({ room, glow: [], glass: [], steel: [], flow: [] });
  const flush = (l) => {
    if (l.steel.length) mesh(l.room, merged(l.steel), steel, `terminal-${l.room}-steel`);
    if (l.glow.length) mesh(l.room, merged(l.glow), glow, `terminal-${l.room}-glow`);
    if (l.glass.length) mesh(l.room, merged(l.glass), glass, `terminal-${l.room}-glass`, 2);
    if (l.flow.length) mesh(l.room, merged(l.flow), flow, `terminal-${l.room}-flow`, 3);
  };
  const beam = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

  // ════ the hall ════
  const hall = lists('hall');
  {
    const zOf = (south) => H.z1 - south;
    for (const [x0, x1] of AISLES.hot) {
      const [w, mx] = [x1 - x0, (x0 + x1) / 2];
      for (const [b0, b1] of AISLES.blocks) {
        const [za, zb] = [zOf(b1), zOf(b0)];
        const [d, mz] = [zb - za, (za + zb) / 2];
        const top = AISLES.rack.h + 0.14;
        hall.glass.push(tinted(w, 0.05, d, mx, top, mz, AMBER, 1.1)); // its roof
        for (const z of [za, zb]) hall.glass.push(tinted(w, top, 0.05, mx, top / 2, z, AMBER, 0.8)); // and a door at each end
        // (the roof’s frame, and each door’s)
        for (const x of [x0, x1]) hall.steel.push(beam(0.1, 0.1, d, x, top + 0.05, mz));
        for (const z of [za, zb]) {
          hall.steel.push(beam(w, 0.1, 0.1, mx, top + 0.05, z), beam(0.08, top, 0.08, mx - 0.04, top / 2, z));
          hall.glow.push(tinted(w - 0.2, 0.05, 0.03, mx, top - 0.12, z + (z === za ? -0.04 : 0.04), AMBER, 2.2));
        }
        hall.glow.push(tinted(0.1, 0.02, d - 0.3, mx, 0.03, mz, AMBER, 1.8));
      }
    }
    // the cold aisles: a strip along each row’s feet, the length of the hall
    for (const [x0, x1] of AISLES.cold) for (const x of [x0 + 0.08, x1 - 0.08]) for (const [b0, b1] of AISLES.blocks) hall.glow.push(tinted(0.07, 0.02, b1 - b0, x, 0.03, zOf((b0 + b1) / 2), CYAN, 1.6));
    // the trays overhead: three down the hall, one across to the core’s door, hung from the roof
    const trayY = 5.7;
    for (const x of TRAYS) {
      for (let z = H.z0 + 3; z < H.z1 - 1; z += 6) hall.steel.push(beam(0.05, H.h - trayY, 0.05, x - 0.45, (H.h + trayY) / 2, z), beam(0.05, H.h - trayY, 0.05, x + 0.45, (H.h + trayY) / 2, z));
      for (const dx of [-0.2, 0.2]) hall.flow.push(strip(x + dx, H.z1 - 1, x + dx, H.z + 0.01, trayY + 0.06, 0.07, dx < 0 ? GREEN : CYAN), strip(x + dx, H.z0 + 1, x + dx, H.z - 0.01, trayY + 0.06, 0.07, dx < 0 ? GREEN : CYAN));
    }
    for (const dz of [-0.2, 0.2]) hall.flow.push(strip(H.x1 - 1, H.z + dz, H.x0 + 0.3, H.z + dz, trayY + 0.06, 0.07, dz < 0 ? GREEN : AMBER));
    // (and the same running in the floor along the cross aisle, into the core)
    for (const dz of [-0.9, 0.9]) hall.flow.push(strip(AISLES.cold[1][0], H.z + dz, H.x0 + 0.3, H.z + dz, 0.04, 0.09, GREEN));
  }

  // ════ the core chamber ════
  const core = lists('core');
  const R = C.x1 - C.x; // the chamber’s radius
  const total = CORE.depth + C.h;
  const ring = coreRing(C.x, C.z);
  // the column: its inner light, scrolling; its sheath; a pulse falling down it
  const glyphs = keep(
    canvasTexture(
      128,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#04140a';
        ctx.fillRect(0, 0, w, h);
        let s = 7;
        const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let y = 0; y < h; y += 8)
          for (let x = 0; x < w; x += 8) {
            const v = rnd();
            if (v < 0.42) continue;
            ctx.fillStyle = v > 0.93 ? '#eafff0' : v > 0.7 ? '#39ff6a' : '#167a36';
            ctx.fillRect(x + 1, y + 1, v > 0.8 ? 6 : 3, 5);
          }
      },
      { repeat: true },
    ),
  );
  glyphs.repeat.set(3, total / 5);
  const innerMat = keep(new THREE.MeshBasicMaterial({ map: glyphs, toneMapped: false }));
  const inner = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.62, 0.62, total, 24, 1, true)), innerMat);
  inner.position.set(C.x, C.h - total / 2, C.z);
  inner.name = 'terminal-core-light';
  inRoom('core', inner);
  // ── the rain of code (terminalRain.js’s rule, terminalRainMat.js’s shader): up the column over its inner light,
  // down the well’s four walls into the dark, round the chamber’s wall as a curtain, and in a band over the
  // screen’s door at the hall’s north end; red and slow while the core is down, green once it is up ──
  const sheet = keep(rainSheet());
  const rains = [];
  const rain = (room, geometry, o, name, order = 3) => {
    const material = keep(rainMaterial(sheet, { deep: !low, ...o }));
    rains.push(material);
    const m = mesh(room, geometry, material, name, order);
    m.frustumCulled = false;
    return m;
  };
  {
    rain('core', new THREE.CylinderGeometry(0.66, 0.66, total, 32, 1, true).translate(C.x, C.h - total / 2, C.z), { cols: 28, rows: Math.round(total / 0.15), fade: [0.02, 0.35], gain: 1.2, dim: 0.09 }, 'terminal-core-rain', 4);
    // (the well’s four walls, each its own run of columns, fading into the dark at its foot)
    const w = CORE.well;
    const walls = [
      [0, -w, 0],
      [0, w, Math.PI],
      [-w, 0, Math.PI / 2],
      [w, 0, -Math.PI / 2],
    ].map(([x, z, yaw]) => new THREE.PlaneGeometry(w * 2 - 0.1, CORE.depth).rotateY(yaw).translate(C.x + x * 0.995, -CORE.depth / 2 - 0.1, C.z + z * 0.995));
    rain('core', merged(walls), { cols: low ? 40 : 52, rows: low ? 66 : 86, fade: [0.04, 0.7], gain: 0.85, dim: 0.04 }, 'terminal-well-rain', 2);
    // (the chamber’s wall, above the consoles, behind the pipe columns)
    const top = C.h - 0.6;
    const foot = 2.4;
    const curtain = new THREE.CylinderGeometry(R - 0.45, R - 0.45, top - foot, low ? 64 : 128, 1, true).translate(C.x, (top + foot) / 2, C.z);
    rain('core', curtain, { cols: low ? 200 : 300, rows: low ? 28 : 40, fade: [0.22, 0.3], gain: 1.05, dim: 0.07 }, 'terminal-core-curtain', 1);
    // (the hall’s north wall, over the screen’s door and the aisles’ signs, the width of the hall)
    const band = new THREE.PlaneGeometry(H.x1 - H.x0 - 1.2, 1.9).translate(H.x, 6.85, H.z0 + 0.22);
    rain('hall', band, { cols: low ? 120 : 170, rows: 8, fade: [0.2, 0.2], gain: 1, dim: 0.08 }, 'terminal-hall-rain', 1);
  }
  const bands = keep(
    canvasTexture(
      8,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = 'rgba(57,255,106,0.10)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(180,255,210,0.9)';
        ctx.fillRect(0, 0, w, 3);
        ctx.fillStyle = 'rgba(57,255,106,0.45)';
        ctx.fillRect(0, 30, w, 2);
      },
      { repeat: true },
    ),
  );
  bands.repeat.set(1, total / 2.5);
  const sheathMat = keep(new THREE.MeshBasicMaterial({ map: bands, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const sheath = new THREE.Mesh(keep(new THREE.CylinderGeometry(CORE.column, CORE.column, total, 32, 1, true)), sheathMat);
  sheath.position.copy(inner.position);
  sheath.renderOrder = 4;
  sheath.name = 'terminal-core-sheath';
  inRoom('core', sheath);
  const pulseMap = keep(
    canvasTexture(8, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
  );
  const pulseMat = keep(new THREE.MeshBasicMaterial({ map: pulseMap, color: new THREE.Color(0.7, 2.2, 1.1), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const pulse = new THREE.Mesh(keep(new THREE.CylinderGeometry(CORE.column + 0.12, CORE.column + 0.12, 3.2, 32, 1, true)), pulseMat);
  pulse.renderOrder = 5;
  pulse.name = 'terminal-core-pulse';
  inRoom('core', pulse);
  // its halo, and the light it throws on the deck round the well (unlit: a glow, not a lamp)
  const haloMat = keep(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(0.3, 1.1, 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(C.x, 5.2, C.z);
  halo.scale.set(13, 16, 1);
  halo.renderOrder = 6;
  inRoom('core', halo);
  const spillMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  {
    // (round the well’s square mouth: bright at its lip, gone four metres out)
    const g = [];
    const w = CORE.well;
    const quad = (pts) => {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap(([x, z]) => [C.x + x, 0.05, C.z + z])), 3));
      b.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0.05, 0.3, 0.12, 0.05, 0.3, 0.12, 0, 0, 0, 0, 0, 0]), 3));
      b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(8), 2));
      b.setIndex([0, 2, 1, 0, 3, 2]);
      return b;
    };
    const o = w + 4;
    g.push(quad([[-w, -w], [w, -w], [o, -o], [-o, -o]]), quad([[w, w], [-w, w], [-o, o], [o, o]]), quad([[-w, w], [-w, -w], [-o, -o], [-o, o]]), quad([[w, -w], [w, w], [o, o], [o, -o]]));
    const m = mesh('core', merged(g), spillMat, 'terminal-core-spill', 1);
    m.material.side = THREE.DoubleSide;
  }
  // the rings round it, each turning on its own tilt
  const RINGS = low ? 3 : 5;
  const ringMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const rings = new THREE.InstancedMesh(keep(new THREE.TorusGeometry(1, 0.035, 8, 72, TAU * 0.8)), ringMat, RINGS);
  rings.name = 'terminal-core-rings';
  rings.frustumCulled = false;
  for (let i = 0; i < RINGS; i++) rings.setColorAt(i, (i % 2 ? AMBER : GREEN).clone().multiplyScalar(1.7));
  inRoom('core', rings);
  // the shaft: the well’s four walls, going down into the dark; its floor’s glow
  {
    const map = keep(
      canvasTexture(
        256,
        256,
        (ctx, w, h) => {
          ctx.fillStyle = '#070b0d';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#11191d';
          ctx.lineWidth = 3;
          for (let i = 0; i <= 4; i++) {
            ctx.strokeRect((i * w) / 4, 0, w / 4, h / 2);
            ctx.strokeRect((i * w) / 4 - w / 8, h / 2, w / 4, h / 2);
          }
          ctx.fillStyle = '#39ff6a';
          ctx.fillRect(0, h / 2 - 2, w, 3);
          ctx.fillStyle = '#ffb347';
          for (let i = 0; i < 4; i++) ctx.fillRect((i * w) / 4 + 12, h - 22, 20, 5);
          ctx.fillStyle = '#1d6b38';
          for (let i = 0; i < 4; i++) ctx.fillRect((i * w) / 4 + w / 8 - 2, 0, 4, h);
        },
        { repeat: true },
      ),
    );
    map.repeat.set(2, CORE.depth / 6);
    const g = new THREE.BoxGeometry(CORE.well * 2, CORE.depth, CORE.well * 2, 1, 1, 1).translate(C.x, -CORE.depth / 2 - 0.1, C.z);
    // (lit at its mouth, black at its foot)
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) col.fill(g.attributes.position.getY(i) > -1 ? 1.25 : 0.04, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // (its sides only: the mouth and the foot stay open)
    g.setIndex(Array.from(g.index.array).filter((_, i) => Math.floor(i / 6) !== 2 && Math.floor(i / 6) !== 3));
    mesh('core', g, keep(new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.BackSide, toneMapped: false })), 'terminal-core-shaft');
  }
  const footMat = keep(new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0.25, 1.2, 0.5), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const foot = mesh('core', new THREE.PlaneGeometry(CORE.well * 2.6, CORE.well * 2.6).rotateX(-Math.PI / 2).translate(C.x, -CORE.depth + 0.5, C.z), footMat, 'terminal-core-foot', 1);
  // the collars that hold it, the well’s lip, the bridge’s beams
  const lip = [];
  {
    const collar = (r, h, y) => new THREE.CylinderGeometry(r, r, h, 32).translate(C.x, y, C.z);
    core.steel.push(collar(1.55, 0.35, 0.18), collar(1.4, 0.16, 4.4), collar(1.4, 0.16, 8.8), collar(2.4, 1.2, C.h - 0.6), collar(1.7, 0.5, C.h - 1.45));
    const w = CORE.well;
    for (const s of [-1, 1]) {
      core.steel.push(beam(w * 2 + 0.3, 0.14, 0.3, C.x, 0.03, C.z + s * (w + 0.0)), beam(0.3, 0.14, w * 2 + 0.3, C.x + s * w, 0.03, C.z));
      // (the well’s lip: the core’s strips, red till it is up, below)
      lip.push(new THREE.BoxGeometry(w * 2 - 0.4, 0.04, 0.07).translate(C.x, 0.12, C.z + s * (w - 0.12)), new THREE.BoxGeometry(0.07, 0.04, w * 2 - 0.4).translate(C.x + s * (w - 0.12), 0.12, C.z));
      // (the bridge: a beam under each edge, a line of light along it)
      core.steel.push(beam(w - CORE.platform, 0.5, 0.22, C.x + (w + CORE.platform) / 2, -0.3, C.z + s * (CORE.bridge - 0.11)));
      core.flow.push(strip(C.x + w + 3.5, C.z + s * (CORE.bridge - 0.25), C.x + CORE.column + 0.3, C.z + s * (CORE.bridge - 0.25), 0.045, 0.1, GREEN));
    }
    // the plaque’s post, and two bands of light round the drum
    core.steel.push(beam(0.08, 0.8, 0.5, C.x + CORE.column + 0.36, 0.4, C.z));
    for (const [y, colour] of [[3.3, AMBER], [9.2, GREEN]]) {
      const g = new THREE.TorusGeometry(R - 0.32, 0.045, 6, 72).rotateX(Math.PI / 2).translate(C.x, y, C.z);
      const c = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < c.length; i += 3) c.set([colour.r * 1.5, colour.g * 1.5, colour.b * 1.5], i);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      core.glow.push(g);
    }
    // struts from the platform’s corners down to the column, into the dark
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const g = new THREE.CylinderGeometry(0.09, 0.09, 6.5, 8);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(sz * 0.42, 0, -sx * 0.42)));
      g.translate(C.x + sx * (CORE.platform - 1.3), -3.1, C.z + sz * (CORE.platform - 1.3));
      core.steel.push(g);
    }
    // conduits across the deck from each console to the well
    for (const c of ring.desks) {
      const [ux, uz] = [Math.sin(c.a), Math.cos(c.a)];
      const lip = CORE.well / Math.max(Math.abs(ux), Math.abs(uz)) + 0.35;
      core.flow.push(strip(C.x + ux * (R - 2.2), C.z + uz * (R - 2.2), C.x + ux * lip, C.z + uz * lip, 0.045, 0.09, c.i % 2 ? AMBER : GREEN));
    }
  }
  // motes rising up the well
  const MOTES = low ? 0 : 140;
  let motes = null;
  if (MOTES) {
    const pos = new Float32Array(MOTES * 3);
    const speed = new Float32Array(MOTES);
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < MOTES; i++) {
      pos.set([C.x + (rnd() * 2 - 1) * (CORE.well - 0.6), -CORE.depth + rnd() * total, C.z + (rnd() * 2 - 1) * (CORE.well - 0.6)], i * 3);
      speed[i] = 0.5 + rnd() * 1.6;
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(g, keep(new THREE.PointsMaterial({ map: soft, color: new THREE.Color(0.5, 1.6, 0.8), size: 0.16, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    points.frustumCulled = false;
    points.name = 'terminal-core-motes';
    points.renderOrder = 4;
    inRoom('core', points);
    motes = { pos, speed, attr: g.attributes.position };
  }

  // ════ the red strips: round the hall’s walls over the doors, and round the chamber, red until the core is
  // up (its breakers in), then green; one material, its colour set as the core comes up ════
  const alarmMat = keep(new THREE.MeshBasicMaterial({ color: RED.clone(), toneMapped: false }));
  {
    // (the hall’s: down either side of the middle aisle, the way you walk to the screen, and along the cross
    // aisle to the core’s door)
    const [a0, a1] = AISLES.cold[1];
    const hallStrips = [a0 + 0.85, a1 - 0.85].map((x) => beam(0.08, 0.03, H.z1 - H.z0 - 2, x, 0.035, H.z));
    for (const dz of [-1.35, 1.35]) hallStrips.push(beam(a0 + 0.85 - H.x0 - 0.6, 0.03, 0.08, (H.x0 + 0.6 + a0 + 0.85) / 2, 0.035, H.z + dz));
    mesh('hall', merged(hallStrips), alarmMat, 'terminal-hall-alarm');
    // (the chamber’s: round the well’s lip, and a ring on the deck inside the consoles)
    lip.push(new THREE.TorusGeometry(R - 2.6, 0.045, 4, 96).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(C.x, 0.04, C.z));
    mesh('core', merged(lip), alarmMat, 'terminal-core-alarm');
  }

  // ════ the den: a bank of scopes either side of the big screen ════
  const den = lists('den');
  const SCOPE = { cols: 4, rows: 3, w: 512, h: 288 };
  const scopes = keep(canvasTexture(SCOPE.w, SCOPE.h, () => {}));
  {
    const screens = [];
    const [sw, sh] = [1.05, 0.62];
    const z = D.z0 + 0.86;
    DEN.scopes.forEach(([dx, y], i) => {
      const x = D.x + dx;
      const g = new THREE.PlaneGeometry(sw, sh).translate(x, y, z);
      const [cx, cy] = [i % SCOPE.cols, Math.floor(i / SCOPE.cols)];
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / SCOPE.cols, 1 - (cy + 1 - uv.getY(k)) / SCOPE.rows);
      screens.push(g);
      den.steel.push(beam(sw + 0.12, sh + 0.12, 0.1, x, y, z - 0.06));
    });
    mesh('den', merged(screens), keep(new THREE.MeshBasicMaterial({ map: scopes, toneMapped: false })), 'terminal-den-scopes');
    // a line of light under the bank, and round the floor
    den.glow.push(tinted(D.x1 - D.x0 - 2.2, 0.04, 0.04, D.x, 0.95, z, GREEN, 1.6));
    for (const [dx, dz] of DEN.desks) den.flow.push(strip(D.x + dx + 0.5, D.z + dz, D.x1 - 2.4, D.z + dz * 0.2, 0.04, 0.07, AMBER));
  }
  const scopeState = { t: 0, tick: 0 };
  function drawScopes() {
    const ctx = scopes.userData.ctx;
    if (!ctx) return;
    const [cw, ch] = [SCOPE.w / SCOPE.cols, SCOPE.h / SCOPE.rows];
    const n = scopeState.tick;
    for (let i = 0; i < SCOPE.cols * SCOPE.rows; i++) {
      const [x0, y0] = [(i % SCOPE.cols) * cw, Math.floor(i / SCOPE.cols) * ch];
      ctx.fillStyle = '#031006';
      ctx.fillRect(x0, y0, cw, ch);
      const amber = i % 5 === 3;
      ctx.strokeStyle = ctx.fillStyle = amber ? '#ffb347' : '#39ff6a';
      ctx.lineWidth = 2;
      if (i % 3 === 0) {
        // a trace
        ctx.beginPath();
        for (let x = 4; x < cw - 4; x += 4) {
          const y = y0 + ch / 2 + Math.sin((x + n * 9) * 0.11 + i) * ch * 0.22 + Math.sin((x + n * 5) * 0.37 + i * 2) * ch * 0.1;
          if (x === 4) ctx.moveTo(x0 + x, y);
          else ctx.lineTo(x0 + x, y);
        }
        ctx.stroke();
      } else if (i % 3 === 1) {
        // bars
        for (let b = 0; b < 9; b++) {
          const v = 0.2 + 0.7 * Math.abs(Math.sin(n * 0.31 + b * 1.7 + i));
          ctx.fillRect(x0 + 10 + b * 12, y0 + ch - 10 - v * (ch - 24), 8, v * (ch - 24));
        }
      } else {
        // a log going by
        for (let l = 0; l < 7; l++) {
          const k = (n + l + i * 3) % 11;
          ctx.globalAlpha = l === 6 ? 1 : 0.55;
          ctx.fillRect(x0 + 8, y0 + 10 + l * 11, 18 + ((k * 37) % (cw - 40)), 5);
        }
        ctx.globalAlpha = 1;
      }
    }
    scopes.needsUpdate = true;
  }
  drawScopes();

  // ════ the plant ════
  const plant = lists('plant');
  {
    for (const [px, pz] of PLANT.chillers) {
      const [x, z] = [P.x0 + px, P.z0 + pz];
      const toAisle = pz < 6 ? 1 : -1;
      // (a line of light from each chiller’s foot to the aisle: its gauge is the chiller’s own, the Meshy piece’s)
      plant.flow.push(strip(x, z + toAisle * 0.9, x, P.z0 + 6 - toAisle * 0.2, 0.04, 0.08, CYAN));
    }
    plant.flow.push(strip(P.x1 - 1.2, P.z0 + 6, P.x0 + 0.3, P.z0 + 6, 0.04, 0.1, CYAN));
    // hangers for the pipe runs
    for (const pz of [3.2, 8.8]) for (let x = P.x0 + 1.4; x < P.x1 - 1; x += 3.6) plant.steel.push(beam(0.06, P.h - PLANT.pipeY - 0.9, 0.06, x, (P.h + PLANT.pipeY + 0.9) / 2, P.z0 + pz));
  }
  // cold air rising off the chillers
  const mist = [];
  if (!low) {
    const mat = keep(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(0.55, 0.85, 1), transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }));
    PLANT.chillers.forEach(([px, pz], i) => {
      const s = new THREE.Sprite(mat);
      s.userData = { x: P.x0 + px, z: P.z0 + pz, t: i / PLANT.chillers.length };
      s.renderOrder = 5;
      inRoom('plant', s);
      mist.push(s);
    });
  }

  for (const l of [hall, core, den, plant]) flush(l);

  // ════ the kit’s pieces ════
  let blades = null; // { meshes, at: [{ x, y, z, s, wall, yaw, k }] }
  // (the Meshy pieces with it: where one is in, the kit’s stand-in for it is left out; on low the plant keeps the
  // kit’s tanks and the core its collars alone, since the plant’s door looks through the hall into the chamber and
  // its view, the hall’s racks and all, is then over low’s row)
  const made = (piece) => Promise.resolve(load(madeUrl(piece, tier))).catch(() => null);
  const ready = Promise.all([load(kitUrl(tier)), low ? null : made('housing'), made('desk'), low ? null : made('chiller')])
    .then(([gltf, housingGltf, deskGltf, chillerGltf]) => {
      if (gone) return;
      const stand = (g, piece, at, room) => standMade(g?.scene, MADE[piece], at, room, { inRoom, keep, name: piece });
      stand(housingGltf, 'housing', [[C.x, C.z, 0]], 'core');
      const desks = stand(deskGltf, 'desk', DEN.desks.map(([dx, dz, yaw]) => [D.x + dx, D.z + dz, yaw]), 'den');
      // (the chillers’ pipes into the aisle down the plant’s middle: the north row’s faces south, the south row’s north)
      const chillers = stand(chillerGltf, 'chiller', PLANT.chillers.map(([px, pz]) => [P.x0 + px, P.z0 + pz, pz < 6 ? 0 : Math.PI]), 'plant');
      if (!gltf) return;
      const got = new Map();
      const piece = (name) => {
        if (!got.has(name)) {
          const node = gltf.scene.getObjectByName(name);
          got.set(name, node ? partsOf(node) : null);
        }
        return got.get(name);
      };
      const byRoom = new Map(); // `${room}|${material name}` → { material, list }
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      // a piece stood at x, y, z, turned yaw about y (after a tip about x), scaled
      const put = (name, room, x, y, z, yaw = 0, scale = 1, tip = 0) => {
        const p = piece(name);
        if (!p) return;
        const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
        m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(tip, yaw, 0, 'YXZ')), new THREE.Vector3(...s));
        for (const part of p.parts) {
          const key = `${room}|${part.material.name}`;
          if (!byRoom.has(key)) byRoom.set(key, { room, material: keep(part.material.clone()), list: [] });
          byRoom.get(key).list.push(plain(part.geometry).applyMatrix4(m4));
        }
      };

      // the hall: vents down the outer cold aisles, the trays, cables behind the last rows
      for (const [x0, x1] of [AISLES.cold[0], AISLES.cold[2]]) for (let s = 2.6; s < H.z1 - H.z0 - 2; s += 3.4) put('vent', 'hall', (x0 + x1) / 2, 0.08, H.z1 - s, Math.PI / 2, 1.2);
      for (const x of TRAYS) for (let z = H.z0 + 2.2; z < H.z1 - 2; z += 4) put('truss', 'hall', x, 5.7, z + 0.9, 0, [1, 1, 1]);
      for (let x = H.x0 + 2.4; x < H.x1 - 2; x += 4) put('truss', 'hall', x, 5.62, H.z, Math.PI / 2);
      for (const s of [-1, 1]) for (const z of [H.z0 + 5, H.z1 - 5]) put('cable', 'hall', s * (H.x1 - 1.6), 0.02, z, s > 0 ? 0 : Math.PI, 0.9);
      for (const s of [-1, 1]) for (const z of [H.z0 + 1.2, H.z1 - 1.2]) put('pipes', 'hall', s * (H.x1 - 1.5), 0, z, 0, [1, H.h / 5, 1]);

      // the core: rails round the well, along the bridge and round the platform; the platform’s disc;
      // consoles and pipes round the wall
      {
        const w = CORE.well;
        const rail = (x, z, yaw, len) => put('rail', 'core', C.x + x, 0.1, C.z + z, yaw, [len / 3.92, 1.15, 1]);
        for (const s of [-1, 1]) {
          for (let i = 0; i < 4; i++) rail(-w + (i + 0.5) * (w / 2), s * (w + 0.12), 0, w / 2); // north and south
          for (let i = 0; i < 4; i++) rail(-w - 0.12, -w + (i + 0.5) * (w / 2), Math.PI / 2, w / 2); // west
          // east, either side of the bridge
          const l = w - CORE.bridge;
          rail(w + 0.12, s * (CORE.bridge + l / 4), Math.PI / 2, l / 2);
          rail(w + 0.12, s * (CORE.bridge + (3 * l) / 4), Math.PI / 2, l / 2);
          rail((w + CORE.platform) / 2, s * (CORE.bridge - 0.06), 0, w - CORE.platform); // the bridge
          rail(0, s * (CORE.platform - 0.08), 0, CORE.platform * 2); // the platform, north and south
          const pl = CORE.platform - CORE.bridge;
          rail(CORE.platform - 0.08, s * (CORE.bridge + pl / 2), Math.PI / 2, pl); // and beside the bridge’s end
        }
        rail(-CORE.platform + 0.08, 0, Math.PI / 2, CORE.platform * 2);
        put('disc', 'core', C.x, 0.02, C.z, 0, (CORE.platform * 2 - 0.3) / 6);
        for (const c of ring.desks) put('desk', 'core', c.x, 0, c.z, c.a + Math.PI, 1.25);
        for (const c of ring.pipes) for (const y of low ? [0, 5] : [0, 5, 10]) put('pipes', 'core', c.x, y, c.z, c.a, [1.3, y === 10 ? (C.h - 10) / 5 : 1, 1.3]);
        for (const c of ring.pipes) put('access', 'core', C.x + Math.sin(c.a + 0.13) * (R - 1.25), 1.15, C.z + Math.cos(c.a + 0.13) * (R - 1.25), c.a + Math.PI / 2, 1.4);
      }

      // the den: the operators’ consoles, lamps, cables
      if (!desks) for (const [dx, dz, yaw] of DEN.desks) put('desk', 'den', D.x + dx, 0, D.z + dz, yaw, 1.2);
      for (const [dx, dz] of DEN.lamps) put('lamp', 'den', D.x + dx, 0, D.z + dz, Math.atan2(-dx, -dz), 1.3);
      put('coil', 'den', D.x + 1.5, 0.02, D.z + 2.6, 0.6, 1.4);
      put('coil', 'den', D.x - 2.2, 0.02, D.z - 2.8, 2.4, 1.2);
      put('cable', 'den', D.x1 - 2.6, 0.02, D.z, 0, 0.8);

      // the plant: a tank and a fan’s housing a chiller, pipes up the walls and across, drums, vents
      const fans = [];
      for (const [px, pz] of PLANT.chillers) {
        const [x, z] = [P.x0 + px, P.z0 + pz];
        if (chillers) {
          // (its blades turning in the Meshy chiller’s own ring, a little under its rim)
          const back = pz < 6 ? 1 : -1;
          fans.push({ x: x + chillers.top[0] * back, y: chillers.h - 0.12, z: z + chillers.top[1] * back, s: 0.98 * (MADE.chiller.w / 2.6), wall: 0 });
          continue;
        }
        put('hollow', 'plant', x, 0, z, 0, [1.3, PLANT.tank / 5, 1.3]);
        put('fan', 'plant', x, PLANT.tank, z, 0, 0.98);
        fans.push({ x, y: PLANT.tank + 0.06, z, s: 0.98, wall: 0 });
      }
      for (const [px, y, side] of PLANT.wallFans) {
        const z = side < 0 ? P.z0 + 0.95 : P.z1 - 0.95;
        // (a fan lies flat in the kit: tipped up onto the wall, its face into the room)
        put('fan', 'plant', P.x0 + px, y, z, 0, 1.45, (side < 0 ? 1 : -1) * (Math.PI / 2));
        fans.push({ x: P.x0 + px, y, z: z + (side < 0 ? 0.18 : -0.18), s: 1.45, wall: side < 0 ? 1 : -1 });
      }
      for (const pz of [3.2, 8.8]) for (let x = P.x0 + 2.6; x < P.x1 - 2; x += 4.1) put('pipeRun', 'plant', x, PLANT.pipeY, P.z0 + pz, 0);
      for (const x of [P.x0 + 1.3, P.x1 - 1.3]) for (const z of [P.z0 + 1.3, P.z1 - 1.3]) put('pipes', 'plant', x, 0, z, 0, [1.2, P.h / 5, 1.2]);
      for (const [px, pz] of PLANT.drums) put('barrel', 'plant', P.x0 + px, 0, P.z0 + pz, px, 1.25);
      for (const px of [2.6, 7, 11.2]) put('vent', 'plant', P.x0 + px, 0.08, P.z0 + 6, 0, 1.1);
      put('cable', 'plant', P.x1 - 1.6, 0.02, P.z0 + 6, 0, 0.7);

      for (const { room, material, list } of byRoom.values()) mesh(room, merged(list), material, `terminal-${room}-kit`);

      // the fans’ blades, each turning
      const b = piece('blade');
      if (b) {
        const meshes = b.parts.map((part) => {
          const im = new THREE.InstancedMesh(keep(plain(part.geometry)), keep(part.material.clone()), fans.length);
          im.name = 'terminal-plant-blades';
          im.frustumCulled = false;
          return inRoom('plant', im);
        });
        blades = { meshes, at: fans.map((f, i) => ({ ...f, k: 0.7 + ((i * 37) % 10) / 14 })) };
      }
      for (const p of got.values()) for (const part of p?.parts ?? []) (part.geometry.dispose(), part.material.dispose());
    })
    .catch(() => null);

  // ── stepped with who walks ──
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const e = new THREE.Euler();
  const X = new THREE.Vector3(1, 0, 0);
  let clock = 0;
  let spun = 0; // (the core’s own clock, slowed while it is down)
  let beat = 0; // the core’s pulse, 0 to 1 down the column
  // the core’s power, 0 down … 1 up: up once the three breakers are in (the store’s row `breakers`), as you
  // left it on another visit; asked of the store four times a second
  let up = Boolean(doing?.done('breakers'));
  let power = up ? 1 : 0;
  let ask = 0;
  let shown = -1;
  const showPower = () => {
    const look = coreLook(power);
    innerMat.color.setScalar(look.light * 0.45);
    ringMat.color.setScalar(look.light);
    sheathMat.opacity = 0.12 + 0.4 * look.light;
    haloMat.color.copy(HALO_DOWN).lerp(HALO_UP, power);
    alarmMat.color.copy(RED).multiplyScalar(1.6).lerp(ALARM_UP, power);
    shown = power;
    return look;
  };
  let look = showPower();
  let rainFlow = 0;
  // (its things to do: the three breakers on the hall’s walls, homeDo.js’s)
  const breakers = things ? createBreakers({ tier, things, inRoom, keep, load, doing }) : null;
  return {
    ready: breakers ? Promise.all([ready, breakers.ready]) : ready,
    offers: (spot) => breakers?.offers(spot) ?? true,
    // what its lamps read (terminal.js’s rows): the core’s power, and its pulse, how strong and how far down
    lit: () => ({ t: clock, core: power, beat: pulse.visible ? look.beat : 0, beatY: pulse.position.y }),
    use: (spot) => breakers?.use(spot),
    update(dt, me = null) {
      clock += dt;
      breakers?.update(dt);
      ask -= dt;
      if (ask <= 0) (ask = 0.25), (up = Boolean(doing?.done('breakers')));
      power = coreToward(power, up, dt);
      // (the rain’s flow: a tenth of its pace while the core is down)
      rainFlow += dt * look.spin;
      for (const m of rains) setRain(m, rainFlow, power);
      if (power !== shown) look = showPower();
      flowMap.offset.x = -(clock * 0.9) % 1;
      // how near the core you stand: 1 at the column, 0 from the hall
      const near = me ? Math.max(0, 1 - Math.hypot(me.x - C.x, me.z - C.z) / (R + 6)) : 0;
      if (shows('core')) {
        // (a core that is down scrolls and turns slowly, dim, and no pulse falls down it: coreLook)
        spun += dt * look.spin;
        glyphs.offset.y = (spun * (0.35 + near * 0.5)) % 1;
        bands.offset.y = -(spun * 0.22) % 1;
        beat += (dt * look.spin) / (2.8 - near * 1.5);
        if (beat > 1.25) beat = 0;
        const y = C.h - Math.min(1, beat) * total;
        pulse.position.set(C.x, y, C.z);
        pulse.visible = beat <= 1 && look.beat > 0;
        pulseMat.opacity = look.beat;
        // (the glow swells a little as the pulse passes the deck, and the well’s foot as it lands: turned down
        // to match the still lamps the station’s rows give the chamber, homeLights.js’s)
        const pass = Math.exp(-((y - 2) ** 2) / 30) * look.beat;
        const land = beat > 0.9 ? Math.max(0, 1 - (beat - 0.9) / 0.35) * look.beat : 0;
        const breathe = 0.75 + 0.25 * Math.sin(clock * 1.7);
        haloMat.opacity = (0.14 + 0.04 * breathe + 0.08 * pass) * (0.4 + 0.6 * look.light);
        spillMat.opacity = (0.5 + 0.08 * breathe + 0.15 * pass) * look.light;
        footMat.opacity = (0.35 + 0.3 * land) * look.light;
        foot.visible = true;
        for (let i = 0; i < RINGS; i++) {
          const dir = i % 2 ? -1 : 1;
          q.setFromAxisAngle(UP, dir * spun * (0.35 + i * 0.12) * (1 + near * 1.6));
          q2.setFromEuler(e.set(Math.PI / 2 + 0.22 * Math.sin(clock * 0.3 + i * 1.3), 0, 0.18 * Math.cos(clock * 0.23 + i)));
          const r = 1.75 + (i % 3) * 0.42;
          m4.compose(v.set(C.x, 3.4 + i * ((C.h - 6) / RINGS) + 0.25 * Math.sin(clock * 0.6 + i * 2), C.z), q.multiply(q2), s3.set(r, r, r * 1.6));
          rings.setMatrixAt(i, m4);
        }
        rings.instanceMatrix.needsUpdate = true;
        if (motes) {
          const { pos, speed, attr } = motes;
          for (let i = 0; i < speed.length; i++) {
            pos[i * 3 + 1] += speed[i] * dt;
            if (pos[i * 3 + 1] > C.h - 0.5) pos[i * 3 + 1] = -CORE.depth;
          }
          attr.needsUpdate = true;
        }
      }
      if (shows('den')) {
        scopeState.t += dt;
        if (scopeState.t > 0.22) {
          scopeState.t = 0;
          scopeState.tick++;
          drawScopes();
        }
      }
      if (shows('plant')) {
        if (blades)
          blades.at.forEach((f, i) => {
            q.setFromAxisAngle(UP, clock * 7 * f.k);
            if (f.wall) q.premultiply(q2.setFromAxisAngle(X, f.wall * (Math.PI / 2)));
            m4.compose(v.set(f.x, f.y, f.z), q, s3.set(f.s, f.s, f.s));
            for (const im of blades.meshes) im.setMatrixAt(i, m4);
          });
        if (blades) for (const im of blades.meshes) im.instanceMatrix.needsUpdate = true;
        for (const s of mist) {
          const t = (s.userData.t + clock * 0.16) % 1;
          s.position.set(s.userData.x + Math.sin(t * 5 + s.userData.x) * 0.2, PLANT.tank + 0.4 + t * 2.6, s.userData.z);
          const k = 1.2 + t * 2.2;
          s.scale.set(k, k, 1);
          s.visible = t > 0.03 && t < 0.97;
        }
      }
    },
    dispose() {
      gone = true;
      breakers?.dispose();
      rings.dispose();
      for (const im of blades?.meshes ?? []) im.dispose();
    },
  };
}
