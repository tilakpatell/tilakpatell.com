// The second Death Star's deflector shield as the galaxy draws it, on either
// renderer: the bubble round the station, and the beam that projects it,
// rising from the generator on Endor's surface to where it meets the bubble.
// The bubble's material is handed in (./shieldShell.js's GLSL, or
// ./nodes/shieldShell.js's nodes: the same look line for line), and so is the
// plain material the beam is drawn with (three's MeshBasicMaterial, or its
// node twin), so the two renderers build the same meshes with the same flags.
//
// The look (docs/superpowers/landed/galaxy/2026-12-19-the-second-death-star-
// made-again.md): ROTJ's shield is never seen in the film but on the
// briefing's hologram, so it is all but clear here. You see it only edge on:
// a thin, crisp, shimmering rim. A fine lattice of hexagons shows near that
// rim, where a ship strikes it, and where the beam feeds it. The beam is a
// narrow white-blue core in a soft glow, a little wider as it rises, with
// pulses running up it, a glow on the ground where it starts and a splash
// where it meets the shield. It fades with the shield when the strike team
// brings that down.
//
// buildShield({ parent, at, R, moonR, material, Basic, small }) →
//   { bubble, update(t, dt, camera, on), hit(point), dispose() }
//   `at` the station's centre (a Vector3 in `parent`'s frame, the moon at its
//   origin), `R` the bubble's radius, `moonR` the moon's; `on` the shield's
//   0..1 (the world eases it). hit(point) lights the bubble where `point`
//   (world space) is, or all round it with none.

import * as THREE from 'three';

// the lattice: hexagons a cube face across (so about 1.5 units each on the
// second Death Star's 92-unit bubble)
export const SHIELD_CELLS = 30;
// the shimmer's phase runs round once every SHIMMER seconds, so its waves
// (whole turns of it) never jump
export const SHIMMER = 180;

// the beam, in the bubble's radii: its core's width at the ground and where
// it meets the shield, its glow's, the ground's glow and the splash
const BEAM = { core: [0.008, 0.016], glow: [0.06, 0.13], ground: 0.11, splash: 0.2 };
// how fast the pulses rise (in the beam's lengths a second), and how many
// are on it at once
const PULSE = { speed: 0.35, count: 5 };

const TAU = Math.PI * 2;
const frac = (x) => x - Math.floor(x);

function dataTexture(w, h, fill, repeat = false) {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const v = Math.round(255 * Math.min(1, Math.max(0, fill((i + 0.5) / w, (j + 0.5) / h))));
      data.set([v, v, v, 255], (j * w + i) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// across the beam a soft bell; up it, brightest at the ground, a little
// brighter again where it feeds the shield, and gone at both ends
const beamTexture = () =>
  dataTexture(64, 128, (u, v) => {
    const x = u * 2 - 1;
    const across = Math.exp(-x * x * 9) * (1 - Math.abs(x) ** 8);
    const along = (0.55 + 0.45 * Math.exp(-v * 5) + 0.35 * Math.exp(-(1 - v) * 18)) * Math.min(1, v / 0.012) * Math.min(1, (1 - v) / 0.02);
    return across * along;
  });

// the pulses running up it (as alpha: three's alpha maps read green)
const pulseTexture = () =>
  dataTexture(4, 64, (u, v) => {
    const p = (c, s) => Math.exp(-(((v - c) * s) ** 2));
    return 0.62 + 0.38 * Math.max(p(0.25, 9), 0.6 * p(0.7, 14));
  }, true);

// a round glow, gone at its edge
const glowTexture = () =>
  dataTexture(64, 64, (u, v) => {
    const r = Math.hypot(u * 2 - 1, v * 2 - 1);
    return (Math.exp(-r * r * 10) + 0.22 * Math.exp(-r * r * 2.5)) * Math.max(0, 1 - r) ** 1.5;
  });

// a strip up the beam's axis (y from 0 to 1), `w0` wide at its foot and `w1`
// at its head, in rows, so its texture runs true as it widens
function strip(w0, w1, rows = 24) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, rows);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.5;
    pos.setXYZ(i, pos.getX(i) * (w0 + (w1 - w0) * y), y, 0);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

export function buildShield({ parent, at, R, moonR, material, Basic, small = false }) {
  const made = [];
  const keep = (x) => (made.push(x), x);
  const bubble = new THREE.Mesh(keep(new THREE.SphereGeometry(R, small ? 64 : 128, small ? 40 : 80)), material);
  bubble.position.copy(at);
  parent.add(bubble);

  // up from the moon's centre through the station: the beam's foot on the
  // ground under it, its head where it meets the bubble
  const up = at.clone().normalize();
  const len = at.length() - R - moonR;
  material.uniforms.uFeed.value.copy(up).negate();
  const beam = [];
  const glows = [];
  if (len > 0) {
    const foot = up.clone().multiplyScalar(moonR);
    const tex = keep(beamTexture());
    const pulses = keep(pulseTexture());
    pulses.repeat.set(1, PULSE.count);
    const glowTex = keep(glowTexture());
    const plain = (map, alphaMap, color) =>
      keep(new Basic({ map, alphaMap, color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    for (const [w, color] of [
      [BEAM.glow, [0.16, 0.42, 0.85]],
      [BEAM.core, [1.15, 1.45, 1.75]],
    ]) {
      const m = new THREE.Mesh(keep(strip(w[0] * R, w[1] * R)), plain(tex, pulses, color));
      m.position.copy(foot);
      m.scale.set(1, len, 1);
      m.frustumCulled = false;
      parent.add(m);
      beam.push(m);
    }
    for (const [size, where, color] of [
      [BEAM.ground * R, up.clone().multiplyScalar(moonR + BEAM.ground * R * 0.15), [0.85, 1.15, 1.45]],
      [BEAM.splash * R, at.clone().addScaledVector(up, -R), [0.3, 0.62, 1.0]],
    ]) {
      const g = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), plain(glowTex, null, color));
      g.position.copy(where);
      parent.add(g);
      glows.push(g);
    }
  }

  const cam = new THREE.Vector3();
  const view = new THREE.Vector3();
  const side = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const local = new THREE.Vector3();
  return {
    bubble,
    // the shimmer and the pulses run on, the beam turns about its axis to
    // face the eye, and everything fades with the shield
    update(t, dt, camera, on) {
      material.uniforms.uT.value = frac(t / SHIMMER) * TAU;
      const shown = on > 0.004;
      // (the light breathes a little, as a projector's would)
      const k = on * (0.93 + 0.07 * Math.sin(t * 5.3) * Math.sin(t * 2.1));
      for (const m of [...beam, ...glows]) {
        m.visible = shown;
        m.material.opacity = k;
      }
      for (const m of beam) m.material.alphaMap.offset.y = -frac(t * PULSE.speed) * PULSE.count;
      if (!shown || !camera || !beam.length) return;
      camera.updateMatrixWorld();
      parent.worldToLocal(cam.setFromMatrixPosition(camera.matrixWorld));
      view.copy(cam).sub(beam[0].position);
      view.addScaledVector(up, -view.dot(up));
      if (view.lengthSq() > 1e-8) {
        view.normalize();
        side.crossVectors(up, view);
        basis.makeBasis(side, up, view);
        for (const m of beam) m.quaternion.setFromRotationMatrix(basis);
      }
      for (const g of glows) g.lookAt(camera.getWorldPosition(local));
    },
    hit(point) {
      material.uniforms.uHit.value = 1;
      if (point) material.uniforms.uHitAt.value.copy(bubble.worldToLocal(local.set(point.x, point.y, point.z))).normalize();
    },
    dispose() {
      for (const m of [bubble, ...beam, ...glows]) m.removeFromParent();
      for (const x of made) x.dispose();
      material.dispose();
    },
  };
}
