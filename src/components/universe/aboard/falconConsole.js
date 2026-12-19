// The Falcon's engineering station, worked (the rules are lib/aboard/diagnostics.js's): a diagnostic screen over its
// middle panel and three status lamps on the rail above it, one an alignment (red waiting, amber hunting, bright
// amber in the band, green locked, a red flash at a fault). The screen reads the ship as it is (the shields' charge
// and the hull's wear, live) at rest too, so the station is never dead. Its frame is the station's own: falcon.js's
// PARTS.station with the explorer's hold's placing of it (src/components/falcon/hold/station.js), its face toward +z.
//
//   STATION: { at, yaw }: the station's origin and turn in the ship's frame
//   toShip(x, y, z, out) → a point of the station's frame in the ship's
//   createFalconConsole() → { root, show(view), frame(dt, clock, lights), dispose() }
//     view: { diag, needle, shield, wear, active, done }; lights: diagnostics.js's lights(), or null at rest
import * as THREE from 'three';
import { PARTS } from './falcon';
import { STEPS, DIAG } from '../../../lib/aboard/diagnostics';

// (falcon.js's placing of the part, then the explorer's of the station in it: at(3.005, 0, −2.327, −1.101))
const placed = new THREE.Matrix4().makeRotationY(PARTS.station.yaw).setPosition(PARTS.station.x, 0, PARTS.station.z).multiply(new THREE.Matrix4().makeRotationY(-1.101).setPosition(3.005, 0, -2.327));
export const STATION = Object.freeze({ at: Object.freeze(new THREE.Vector3().setFromMatrixPosition(placed).toArray()), yaw: PARTS.station.yaw - 1.101 });
export const toShip = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).applyMatrix4(placed);

export const SCREEN = Object.freeze({ w: 0.372, h: 0.44, at: Object.freeze([0, 1.379, 0.12]), px: Object.freeze([512, 606]) });
const LAMPS = Object.freeze({ xs: [-0.12, 0, 0.12], y: 1.674, z: 0.116, r: 0.011 });
const LAMP = Object.freeze({ set: [0x38ff7a, 1.8], near: [0xffc24a, 2.0], hunt: [0xffa020, 1.1], fault: [0xff2a1a, 2.2], wait: [0x6a1408, 0.45], rest: [0x3a6a20, 0.5] });

export function createFalconConsole() {
  const root = new THREE.Group();
  root.name = 'falcon-console';
  root.applyMatrix4(placed);
  const made = [];
  const keep = (x) => (made.push(x), x);

  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) [canvas.width, canvas.height] = SCREEN.px;
  const tex = canvas ? keep(new THREE.CanvasTexture(canvas)) : null;
  if (tex) tex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = keep(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.88, 0.88, 0.88) }));
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h)), screenMat);
  screen.position.set(...SCREEN.at);
  root.add(screen);

  const lampGeo = keep(new THREE.SphereGeometry(LAMPS.r, 16, 12));
  const lamps = LAMPS.xs.map((x) => {
    const m = keep(new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.25, metalness: 0, emissive: 0x000000 }));
    const o = new THREE.Mesh(lampGeo, m);
    o.position.set(x, LAMPS.y, LAMPS.z);
    root.add(o);
    return m;
  });

  let drawn = '';
  const draw = (v) => {
    if (!canvas) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    const [W, H] = SCREEN.px;
    c.fillStyle = '#04100f';
    c.fillRect(0, 0, W, H);
    // (a screen's faint lines)
    c.fillStyle = 'rgba(80,255,220,0.035)';
    for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);
    c.font = '600 22px ui-monospace, Menlo, Consolas, monospace';
    c.fillStyle = '#7fe8d8';
    c.fillText('ENGINEERING  ·  DIAGNOSTIC', 22, 52);
    c.font = '500 20px ui-monospace, Menlo, Consolas, monospace';
    c.fillStyle = v.shield < 35 ? '#ff8a5c' : '#bdf5ea';
    c.fillText(`SHIELDS ${String(Math.round(v.shield)).padStart(3, ' ')}%`, 22, 98);
    c.fillStyle = v.wear > 0.4 ? '#ff8a5c' : '#bdf5ea';
    c.fillText(`HULL ${String(Math.round((1 - v.wear) * 100)).padStart(3, ' ')}%`, 270, 98);
    STEPS.forEach((s, i) => {
      const y = 186 + i * 116;
      const d = v.diag;
      const now = d && !d.done && d.step === i;
      c.fillStyle = d?.locked[i] ? '#5dff9a' : now ? '#ffd27a' : '#5f8f88';
      c.font = '500 20px ui-monospace, Menlo, Consolas, monospace';
      c.fillText(s.name.toUpperCase(), 22, y);
      c.fillText(d?.locked[i] ? 'LOCKED' : now ? 'ALIGN' : '—', 392, y);
      // the gauge: its track, the band, the needle
      const x0 = 22;
      const w = W - 44;
      c.fillStyle = '#0d2624';
      c.fillRect(x0, y + 16, w, 24);
      if (d) {
        const t = d.targets[i];
        c.fillStyle = d.locked[i] ? 'rgba(93,255,154,0.55)' : 'rgba(93,255,154,0.32)';
        c.fillRect(x0 + (t - DIAG.band) * w, y + 16, 2 * DIAG.band * w, 24);
        const n = now ? v.needle : d.locked[i] ? t : d.starts[i];
        c.fillStyle = now ? '#ffd27a' : '#7a9a94';
        c.fillRect(x0 + n * w - 3, y + 10, 6, 36);
      }
    });
    c.fillStyle = '#7fe8d8';
    c.font = '500 18px ui-monospace, Menlo, Consolas, monospace';
    c.fillText(v.done ? 'CYCLE COMPLETE · SHIELDS RECHARGING' : v.active ? 'TURN TO THE BAND · LOCK' : 'STANDBY', 22, H - 36);
    tex.needsUpdate = true;
  };

  return {
    root,
    show(v) {
      // (redrawn only when what it says has changed: the needle to a pixel's worth)
      const sig = [Math.round(v.shield), Math.round(v.wear * 100), v.active, v.done, v.diag?.step, v.diag?.locked.join(), v.diag?.targets.map((t) => t.toFixed(3)).join(), Math.round((v.needle ?? 0) * 400)].join('|');
      if (sig === drawn) return;
      drawn = sig;
      draw(v);
    },
    frame(dt, clock, states = null) {
      lamps.forEach((m, i) => {
        const s = states ? states[i] : 'rest';
        const [colour, power] = LAMP[s] ?? LAMP.wait;
        const beat = s === 'hunt' ? 0.6 + 0.4 * Math.sin(clock * 6) : s === 'fault' ? (Math.sin(clock * 24) > 0 ? 1 : 0.2) : 1;
        m.emissive.setHex(colour);
        m.emissiveIntensity = power * beat;
      });
    },
    dispose() {
      root.removeFromParent();
      for (const x of made) x.dispose?.();
    },
  };
}
