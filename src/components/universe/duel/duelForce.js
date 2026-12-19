// The Force in the duel, felt: what a push, a pull, a slow or a hold does to
// the picture besides moving the one it lands on (the rules move them). The
// air ripples once where the Force goes (a faint ring, pale and soft, that
// travels from the hand to the one pushed, or from them to the hand for a
// pull, spreads wide along the floor for a slow, and tightens round a throat
// for a hold), the camera is dollied by it when it is yours, and it sounds
// (./duelSound.js's force). A Force that misses is a weaker breath of it.
//
// A ring is a soft annulus on a flat quad (a DataTexture on MeshBasicMaterial,
// additive: no shader of its own), a few made at the start and lent out.
//
//   RIPPLE: { push, pull, slow, hold } → { from, to, secs, peak } radius (m) at its start and end, life (s), brightest
//   forceLook(event) → { move, k, ripple, dolly, zoom } | null   pure: the fight's push and force events
//     k: 1 landed, 0.35 missed; dolly (m, + back) and zoom (°) the camera's nudge when the player gave it
//   createForceRipples(scene, { count }) → { play(look, from, to), update(dt), live(), dispose() }
//     from, to: [x, z] the one who gave it and the one it went at

import * as T from 'three';

export const RIPPLE = Object.freeze({
  push: Object.freeze({ from: 0.22, to: 1.5, secs: 0.42, peak: 0.2 }),
  pull: Object.freeze({ from: 1.4, to: 0.18, secs: 0.45, peak: 0.18 }),
  slow: Object.freeze({ from: 0.5, to: 5.5, secs: 0.95, peak: 0.1 }),
  hold: Object.freeze({ from: 0.6, to: 0.22, secs: 0.7, peak: 0.16 }),
});
const HAND = 1.25; // m: a push leaves at the hand's height, a hold closes at the throat's (1.5)

export function forceLook(e) {
  const move = e?.type === 'push' ? 'push' : e?.type === 'force' ? e.move : null;
  if (!RIPPLE[move]) return null;
  const k = e.result === 'miss' ? 0.35 : 1;
  return {
    move,
    k,
    ripple: RIPPLE[move],
    dolly: move === 'push' ? 0.26 * k : move === 'pull' ? -0.2 * k : 0,
    zoom: move === 'slow' ? 2.6 * k : move === 'hold' ? -1.4 * k : 0,
  };
}

// a soft ring: brightest at 0.82 of the quad's half-width, fading to nothing either side
function ringTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - half, y - half) / half;
      const a = Math.exp(-((r - 0.82) ** 2) / 0.006) + 0.25 * Math.exp(-((r - 0.7) ** 2) / 0.03);
      const i = (y * size + x) * 4;
      data[i] = 230;
      data[i + 1] = 240;
      data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.min(1, a) * (r < 1 ? 1 : 0));
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createForceRipples(scene, { count = 4 } = {}) {
  const tex = ringTexture();
  const geo = new T.PlaneGeometry(2, 2);
  const rings = Array.from({ length: count }, () => {
    const mat = new T.MeshBasicMaterial({ map: tex, color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false });
    const mesh = new T.Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    return { mesh, mat, t: 0, life: 0, look: null, from: new T.Vector3(), to: new T.Vector3() };
  });
  let next = 0;
  const up = new T.Vector3(0, 1, 0);
  const way = new T.Vector3();
  return {
    play(look, from, to) {
      if (!look) return;
      const r = rings[next];
      next = (next + 1) % rings.length;
      r.look = look;
      r.t = 0;
      r.life = look.ripple.secs;
      const y = look.move === 'hold' ? 1.5 : look.move === 'slow' ? 0.04 : HAND;
      r.from.set(from[0], y, from[1]);
      r.to.set(to[0], y, to[1]);
      r.mesh.visible = true;
    },
    update(dt) {
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.t += dt;
        const s = Math.min(1, r.t / r.life);
        if (s >= 1) {
          r.mesh.visible = false;
          r.mat.opacity = 0;
          continue;
        }
        const { move, ripple, k } = r.look;
        const ease = 1 - (1 - s) ** 2;
        const radius = ripple.from + (ripple.to - ripple.from) * ease;
        r.mesh.scale.setScalar(radius);
        // (in fast, out slow: brightest a fifth of the way through)
        r.mat.opacity = ripple.peak * k * Math.min(1, s * 5) * (1 - s) ** 1.5;
        way.subVectors(r.to, r.from);
        if (move === 'slow') {
          r.mesh.position.copy(r.from);
          r.mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), up);
        } else if (move === 'hold') {
          r.mesh.position.copy(r.to);
          r.mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), up);
        } else {
          // travelling down the line between the two, square to it: out from the hand for a push, in for a pull
          const along = move === 'pull' ? 1 - ease : ease;
          r.mesh.position.copy(r.from).addScaledVector(way, 0.15 + 0.7 * along);
          if (way.lengthSq() > 1e-6) r.mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), way.normalize());
        }
      }
    },
    live: () => rings.filter((r) => r.mesh.visible).length,
    dispose() {
      for (const r of rings) {
        scene.remove(r.mesh);
        r.mat.dispose();
      }
      geo.dispose();
      tex.dispose();
    },
  };
}
