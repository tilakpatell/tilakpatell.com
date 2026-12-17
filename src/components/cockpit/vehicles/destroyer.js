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

// The painted panes of space in the room's windows (bridge.js's `sky`: a
// shader with `uStanding`), which would cover the outside scene.
export const isPane = (o) => Boolean(o.isInstancedMesh && o.material?.uniforms?.uStanding);

export async function build({ renderer, level, reduced = false, coarse = false }) {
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
  room.scene.traverse((o) => {
    if (isPane(o)) o.visible = false;
  });
  const environment = room.scene.environment;
  room.scene.environment = null;

  const space = sky({ seed: 41, nebula: ['#141c30', '#20182c'], band: [0.3, 1, -0.2], count: Math.round(5200 * (level?.stars ?? 1)) });
  outside.add(space.group);
  const hyper = hyperspace({ count: level?.streaks ?? 1800, seed: 43 });
  outside.add(hyper.group);
  const jumpColor = new THREE.Color();
  const jump = new THREE.PointLight(0x9fc4ff, 0, 30, 1.4);
  jump.position.set(0, 2.2, -9);
  inside.add(jump);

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
    rumble: 0.35,
    resize(w, h, px) {
      hyper.resize(w, h, px);
      space.set({ px });
    },
    launch() {},
    update(dt, t, { launching, t: lt, throttle: thr }) {
      room.update(dt);
      const tunnel = launching ? smooth((lt - SNAP) / 260) : 0;
      const pre = launching ? 1 - smooth((thr - 0.3) / 0.35) : 1;
      hyper.update(dt, t, { throttle: launching ? thr : 0, tunnel, shown: 1 });
      space.set({ fade: 0.15 + 0.85 * pre });
      room.bow.space.visible = pre > 0.01;
      const k = hyper.light(jumpColor, { throttle: launching ? thr : 0, tunnel });
      jump.color.copy(jumpColor);
      jump.intensity = reduced ? 0 : k > 0 ? 6 * k : 0;
    },
    dispose() {
      room.dispose();
      renderer.shadowMap.enabled = shadowed;
      environment?.dispose?.();
      maps.forEach((m) => m.dispose());
    },
  };
}
