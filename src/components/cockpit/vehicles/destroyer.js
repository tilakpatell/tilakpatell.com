// The Star Destroyer's seat in the launch: the fifth crew's (universe/
// crewsDestroyer.js). It builds nothing of its own. The room is the bridge
// the decks lane walks (runtime/imperial/bridge.js), mounted here as it is,
// with its own lamps, deck mirror, consoles and watch. You stand at the
// glass, where its "At the glass" spot stands. The hull's bow beyond the glass
// is the room's own (bow.js). It is moved into the launch's outside scene,
// because the cabin's camera sees 40 m and the bow is a kilometre off. The
// room's painted panes of space are hidden, so that scene shows through them:
// the launch's stars, and the tunnel as you go.
//
// Going: the bow holds while the stars stretch, the tunnel snaps round it,
// the flash. The words are the crew's own launch lines.
//
// The room's floor is y = 0, the glass down −z, as the cockpits'; metres.

import * as THREE from 'three';
import { hyperspace, sky } from '../space';
import { smooth } from '../timeline';

// (a step back from bridge.js's spot "At the glass" ([0, 1.7, -7.82]): the frames, the pits' edge and the bow below in one look)
export const EYE = Object.freeze([0, 1.68, -5.9]);
const SNAP = 2150; // ms into the launch: the tunnel snaps round the bow
const DIR = 'models/imperial/interior/';
const MAPS = ['bridge-metal'];

// What the room's builder is handed in the tour (tour.js's `change`): the
// named scans, read here once each, at the size the device can hold.
async function scans(small) {
  const loader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL;
  const maps = new Map();
  await Promise.all(MAPS.map(async (name) => maps.set(name, await loader.loadAsync(`${base}${DIR}${name}${small ? '-sm' : ''}.webp`))));
  return maps;
}

export function prefetch() {
  import('../../../runtime/imperial/bridge').catch(() => {});
}

const BLUE_BASE = new THREE.Color('#246bff');
const BLUE_SNAP = new THREE.Color('#6cb4ff');

// Heavy Imperial warship jump impulse: a crisp, weighty bow pitch kick at
// SNAP (2150 ms) that settles smoothly over ~450 ms.
export function aim(lt) {
  if (!Number.isFinite(lt) || lt < SNAP || lt >= SNAP + 450) return [0, 0];
  const u = (lt - SNAP) / 450;
  const kick = Math.sin(Math.min(1, u / 0.24) * Math.PI * 0.5) * Math.pow(1 - u, 1.8);
  return [0, 0.045 * kick];
}

// Procedural blue volumetric hyperspace reflection texture for the bridge's
// mirror-black deck Reflector (ZERO ShaderMaterials; scrolls via offset.y).
function createHyperspaceReflectTexture() {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#040c24';
  g.fillRect(0, 0, w, h);

  // Billowing electric cobalt and azure cloud bands wrapped seamlessly in Y.
  const bands = [
    { x: 0.16, y: 0.22, rx: 0.18, ry: 0.28, color: 'rgba(20, 82, 235, 0.55)' },
    { x: 0.50, y: 0.55, rx: 0.24, ry: 0.34, color: 'rgba(36, 125, 255, 0.65)' },
    { x: 0.84, y: 0.28, rx: 0.18, ry: 0.28, color: 'rgba(20, 82, 235, 0.55)' },
    { x: 0.34, y: 0.78, rx: 0.16, ry: 0.24, color: 'rgba(68, 168, 255, 0.48)' },
    { x: 0.66, y: 0.82, rx: 0.16, ry: 0.24, color: 'rgba(68, 168, 255, 0.48)' },
  ];
  for (const b of bands) {
    for (const dy of [-1, 0, 1]) {
      const cx = b.x * w;
      const cy = (b.y + dy) * h;
      const r = Math.max(b.rx * w, b.ry * h);
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, b.color);
      grad.addColorStop(0.55, 'rgba(18, 66, 190, 0.24)');
      grad.addColorStop(1, 'rgba(4, 12, 36, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
  }

  // Bright forward heart glow and flowing hyperspace streaks.
  const heart = g.createLinearGradient(0, 0, w, 0);
  heart.addColorStop(0, 'rgba(26, 98, 255, 0.08)');
  heart.addColorStop(0.5, 'rgba(140, 212, 255, 0.52)');
  heart.addColorStop(1, 'rgba(26, 98, 255, 0.08)');
  g.fillStyle = heart;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 28; i++) {
    const sx = ((i * 53 + 17) % w);
    const sy = ((i * 89 + 31) % h);
    const sh = 32 + (i % 5) * 18;
    const sw = 1.5 + (i % 3) * 1.1;
    const alpha = 0.16 + (i % 4) * 0.09;
    g.fillStyle = i % 3 === 0 ? `rgba(176, 228, 255, ${alpha})` : `rgba(64, 158, 255, ${alpha})`;
    for (const dy of [-h, 0, h]) g.fillRect(sx, sy + dy, sw, sh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1, 1.5);
  return tex;
}

// The painted panes of space in the room's windows (bridge.js's `sky`: a
// shader with `uStanding`), which would cover the outside scene.
export const isPane = (o) => Boolean(o.isInstancedMesh && o.material?.uniforms?.uStanding);

export async function build({ renderer, rich = false, level, reduced = false, coarse = false }) {
  const small = Boolean(coarse || level?.id === 'low');
  const maps = await scans(small);
  const { bridge } = await import('../../../runtime/imperial/bridge');
  const room = await bridge((name) => maps.get(name), { renderer });
  // (as the tour has it: the room's key casts its shadow once, through PCF)
  const shadowed = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const aniso = Math.min(level?.aniso ?? 4, renderer.capabilities.getMaxAnisotropy?.() ?? 1);
  maps.forEach((m) => { m.anisotropy = aniso; });

  const inside = new THREE.Group();
  inside.name = 'destroyer-bridge';
  const outside = new THREE.Group();
  outside.name = 'destroyer-outside';
  // the room as one group (its lights, mirror and watch with it); the hull and
  // its space to the outside, the panes hidden
  inside.add(room.scene);
  outside.add(room.bow.root, room.bow.space);

  // Reflection-only hyperspace panes for the mirror-black deck Reflector.
  const reflectTex = createHyperspaceReflectTexture();
  const reflectMat = new THREE.MeshBasicMaterial({
    map: reflectTex,
    color: 0x050a18,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const reflectPanes = [];
  let bridgeKey = null;
  let mirror = null;
  room.scene.traverse((o) => {
    if (!bridgeKey && o.isDirectionalLight) bridgeKey = o;
    if (!mirror && (o.isReflector || typeof o.getRenderTarget === 'function')) mirror = o;
    if (!isPane(o)) return;
    o.visible = false;
    const rp = new THREE.InstancedMesh(o.geometry, reflectMat, o.count);
    rp.instanceMatrix = o.instanceMatrix;
    rp.position.copy(o.position);
    rp.quaternion.copy(o.quaternion);
    rp.scale.copy(o.scale);
    rp.renderOrder = -10;
    rp.frustumCulled = false;
    rp.visible = false;
    (o.parent ?? room.scene).add(rp);
    reflectPanes.push(rp);
  });
  if (mirror) {
    const prevReflect = mirror.onBeforeRender;
    mirror.onBeforeRender = function (...args) {
      if (args[0]?.getRenderTarget?.()?.isWebGLCubeRenderTarget) return;
      for (const p of reflectPanes) p.visible = true;
      try {
        prevReflect?.apply(this, args);
      } finally {
        for (const p of reflectPanes) p.visible = false;
      }
    };
  }

  const keyBase = bridgeKey?.intensity ?? 2.04;
  const bankLights = [];
  const consoleLights = [];
  for (const l of room.lamps?.lights ?? []) {
    const f = l.userData?.fixture ?? '';
    if (f.startsWith('bank-')) bankLights.push(l);
    else if (f.startsWith('pit-') || f.startsWith('side-') || f === 'repeater') consoleLights.push(l);
  }

  const environment = room.scene.environment;
  room.scene.environment = null;

  const space = sky({ seed: 41, nebula: ['#141c30', '#20182c'], band: [0.3, 1, -0.2], count: Math.round(5200 * (level?.stars ?? 1)) });
  outside.add(space.group);
  const hyper = hyperspace({ count: level?.streaks ?? 1800, seed: 43, level: level?.id, srgb: !rich });
  outside.add(hyper.group);

  // Multi-point saturated electric-blue hyperspace viewport light rig.
  const jumpColor = new THREE.Color();
  const jumpDir = new THREE.DirectionalLight(0x246bff, 0);
  jumpDir.position.set(0, 2.3, -12);
  jumpDir.target.position.set(0, 1.0, 2);
  inside.add(jumpDir, jumpDir.target);
  const jumpPoints = [
    [-4.7, 2.0, -5.5],
    [0, 2.05, -7.2],
    [4.7, 2.0, -5.5],
  ].map(([x, y, z]) => {
    const l = new THREE.PointLight(0x246bff, 0, 22, 1.35);
    l.position.set(x, y, z);
    inside.add(l);
    return l;
  });

  return {
    inside,
    outside,
    environment,
    envIntensity: 0.65,
    eye: [...EYE],
    rest: [0, -0.2],
    range: [1.6, 0.4],
    hfov: 84,
    vmin: 56,
    vmax: 92,
    flash: '#e6efff',
    rumble: 0.65,
    aim,
    resize(w, h, px) {
      hyper.resize(w, h, px);
      space.set({ px });
    },
    launch() {},
    update(dt, t, { launching, t: lt, throttle: thr }) {
      room.update(dt);
      const tunnel = launching ? smooth((lt - SNAP) / 260) : 0;
      const pre = 1 - tunnel;
      if (bridgeKey) bridgeKey.intensity = keyBase * (0.14 + 0.86 * pre);
      const bankK = 0.22 + 0.78 * pre;
      for (const l of bankLights) l.intensity *= bankK;
      const consoleK = 0.88 + 0.12 * pre;
      for (const l of consoleLights) l.intensity *= consoleK;
      room.lamps?.faces?.white?.color.multiplyScalar(0.28 + 0.72 * pre);

      hyper.update(dt, t, { throttle: launching ? thr : 0, tunnel, shown: 1 });
      space.set({ fade: 0.15 + 0.85 * pre });
      room.bow.root.visible = pre > 0.05;
      room.bow.space.visible = pre > 0.01;

      const snapBurst = launching && lt >= SNAP && lt <= 2400
        ? smooth((lt - SNAP) / 60) * (1 - smooth((lt - 2210) / 190))
        : 0;
      reflectTex.offset.y = (t * 1.35) % 1;
      const refScale = 0.03 + 1.05 * tunnel + 0.35 * snapBurst;
      reflectMat.color.setRGB(0.45 * refScale, 0.72 * refScale, 1.05 * refScale);

      const k = hyper.light(jumpColor, { throttle: launching ? thr : 0, tunnel });
      jumpColor.copy(BLUE_BASE).lerp(BLUE_SNAP, snapBurst);
      const drive = k > 0 ? Math.min(1.4, k * 0.62) : 0;
      const active = k > 0 || snapBurst > 0;
      const dirFlicker = reduced ? 1 : 0.84 + 0.10 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1.1);
      jumpDir.color.copy(jumpColor);
      jumpDir.intensity = active ? (2.4 * drive + 1.5 * snapBurst) * dirFlicker : 0;
      for (let i = 0; i < jumpPoints.length; i++) {
        const p = jumpPoints[i];
        const ptFlicker = reduced ? 1 : 0.82 + 0.11 * Math.sin(t * 7.3 + i * 1.4) + 0.07 * Math.sin(t * 13.7 + i * 2.1);
        p.color.copy(jumpColor);
        p.intensity = active ? (5.2 * drive + 2.8 * snapBurst) * ptFlicker : 0;
      }
    },
    dispose() {
      hyper.dispose?.();
      reflectMat.dispose();
      reflectTex.dispose();
      room.dispose();
      renderer.shadowMap.enabled = shadowed;
      environment?.dispose?.();
      maps.forEach((m) => m.dispose());
    },
  };
}
