// The RV's radio scanner on the cab's dash, worked (the rules are lib/aboard/radio.js's): a dark set with an amber
// screen and two knobs, facing back into the coach. At rest it shows the nearest place on the map, dim; worked, the
// channel turned to: its number of how many, its frequency, its name, its bearing off the nose and its range in the
// map's own measure. Its screen is drawn on a canvas, again only when what it says changes.
//
//   DASH: [x, z] where it stands on the dash, in the coach's frame (rvPlan.js's)
//   createRvRadio() → { root, settle(build), show(view), at() → the screen's middle, dispose() }
//     view: { beacon (radio.js's), index, count, range (words), active }
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { readout } from '../../../lib/aboard/radio';

export const DASH = Object.freeze([0.18, -1.16]);
const TOP = 0.95; // the dash's height where the ray finds none (the stand-in dash's)
const SET = Object.freeze({ w: 0.24, h: 0.08, d: 0.14 });
const SCREEN = Object.freeze({ w: 0.15, h: 0.052, px: [384, 132] });

export function createRvRadio() {
  const root = new THREE.Group();
  root.name = 'rv-radio';
  root.position.set(DASH[0], TOP, DASH[1]);
  const made = [];
  const keep = (x) => (made.push(x), x);
  const shell = keep(new THREE.MeshStandardMaterial({ color: 0x1c1c1f, metalness: 0.2, roughness: 0.5 }));
  const chrome = keep(new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.28 }));
  const body = new THREE.Mesh(keep(new RoundedBoxGeometry(SET.w, SET.h, SET.d, 3, 0.012)), shell);
  body.position.y = SET.h / 2;
  body.castShadow = body.receiveShadow = true;
  root.add(body);
  for (const x of [-0.088, 0.088]) {
    const knob = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.013, 0.014, 0.016, 24).rotateX(Math.PI / 2)), chrome);
    knob.position.set(x, SET.h / 2, SET.d / 2 + 0.008);
    knob.castShadow = true;
    root.add(knob);
  }
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) [canvas.width, canvas.height] = SCREEN.px;
  const tex = canvas ? keep(new THREE.CanvasTexture(canvas)) : null;
  if (tex) tex.colorSpace = THREE.SRGBColorSpace;
  const glass = keep(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.3, 1.3, 1.3) }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h)), glass);
  screen.position.set(0, SET.h / 2, SET.d / 2 + 0.0015);
  root.add(screen);

  let drawn = '';
  const draw = (v) => {
    const c = canvas?.getContext('2d');
    if (!c) return;
    const [W, H] = SCREEN.px;
    const dim = v.active ? 1 : 0.45;
    c.fillStyle = '#140b02';
    c.fillRect(0, 0, W, H);
    c.fillStyle = `rgba(255,176,64,${0.06 * dim})`;
    for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
    const r = readout(v.beacon);
    c.fillStyle = `rgba(255,186,84,${dim})`;
    c.font = '600 30px ui-monospace, Menlo, Consolas, monospace';
    if (!r) {
      c.fillText('SCAN · NO SIGNAL', 14, 44);
    } else {
      c.fillText(r.freq, 14, 40);
      c.font = '500 20px ui-monospace, Menlo, Consolas, monospace';
      c.fillText(v.active ? `CH ${v.index + 1}/${v.count}` : 'SCAN', W - 112, 36);
      c.font = '600 24px ui-monospace, Menlo, Consolas, monospace';
      c.fillText(r.name.toUpperCase().slice(0, 28), 14, 78, W - 28);
      c.font = '500 19px ui-monospace, Menlo, Consolas, monospace';
      c.fillText(`BRG ${r.bearing}  ${r.rise}  ${v.range ?? ''}`.trim(), 14, 114, W - 28); // (condensed to fit)
    }
    tex.needsUpdate = true;
  };

  return {
    root,
    settle(build) {
      const ray = new THREE.Raycaster(new THREE.Vector3(DASH[0], 1.4, DASH[1]), new THREE.Vector3(0, -1, 0), 0, 1);
      const was = root.parent;
      root.removeFromParent();
      build.updateMatrixWorld(true);
      const hit = ray.intersectObject(build, true).find((h) => h.object.visible && h.point.y > 0.6 && h.point.y < 1.3);
      root.position.y = hit ? hit.point.y : TOP;
      was?.add(root);
    },
    at: (out = new THREE.Vector3()) => out.set(DASH[0], root.position.y + SET.h / 2, DASH[1] + SET.d / 2),
    show(v) {
      const sig = [v.beacon?.id, Math.round(v.beacon?.bearing ?? 0), Math.round(v.beacon?.rise ?? 0), v.range, v.index, v.count, v.active].join('|');
      if (sig === drawn) return;
      drawn = sig;
      draw(v);
    },
    dispose() {
      root.removeFromParent();
      for (const x of made) x.dispose?.();
    },
  };
}
