// Astra's eruption.js timing and fountains. The observer sees the same
// parcels after joining late or moving the floating origin. Distances
// here are flight metres and gravity is the generated world's own.
import * as THREE from 'three';
import { seeded } from '../../../lib/seeded';
import { prefersReducedMotion } from '../../../lib/hooks';
import { eruptionVent } from '../../../lib/land/flight/astraVolcano';

const pulses = [0, 3.12, 6.46, 10.84, 14.53, 19.63, 23.91];
const styles = [
  // Speed at one g (m/s), spread, column height (km), ash loading.
  [87, .20, .26, .24], [66, .56, .15, .66], [82, .23, .17, .16],
  [112, .37, 1.39, 1.18], [136, .36, 1, .96],
];
const smooth = THREE.MathUtils.smoothstep;
export function eruptionState(age) {
  const intensity = smooth(age, 0, .18) * (1 - smooth(age, 39, 54));
  let blast = 0;
  for (const onset of pulses) if (age >= onset) blast += Math.exp(-(age - onset) * 1.15);
  return { intensity, blast: blast * intensity, jet: intensity * (1 - smooth(age, 22, 29)) };
}

function puff() {
  const bytes = new Uint8Array(32 * 32 * 4);
  for (let i = 0; i < 1024; i++) {
    const d = Math.hypot(i % 32 - 15.5, Math.floor(i / 32) - 15.5);
    bytes.set([255, 255, 255, 255 * (1 - smooth(d, 0, 16))], i * 4);
  }
  const map = new THREE.DataTexture(bytes, 32, 32);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function cloud(root, map, count, size, ash) {
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(3 * count), 3);
  const rgba = new THREE.BufferAttribute(new Float32Array(4 * count), 4);
  geometry.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', rgba.setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.PointsMaterial({
    map, size, transparent: true, vertexColors: true, depthWrite: false,
    blending: ash ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = ash ? 'vent-ash' : 'vent-fountain';
  points.frustumCulled = false;
  root.add(points);
  return {
    points, pos, rgba,
    draw(x, y, z, opacity) {
      points.visible = opacity > 0;
      points.position.set(x, y, z);
      material.opacity = opacity;
      pos.needsUpdate = rgba.needsUpdate = true;
    },
    dispose() {
      points.removeFromParent();
      material.dispose();
      geometry.dispose();
    },
  };
}

export function eruptionPlay(ev, { spec, field, root }) {
  const vent = eruptionVent(spec, ev.at);
  if (!vent) return { step() {}, dispose() {} };
  const [x, z] = vent.at;
  const y = Math.max(field.heightAt(x, z), spec.water.level);
  const [speed, spread, column, ash] = styles[vent.family];
  const { gravity, pressure, air } = spec.astra;
  const scale = vent.scale;
  const wind = seeded(ev.seed);
  const drift = (wind() < .5 ? -1 : 1) * (.82 + .5 * wind());
  const entrainment = air ? smooth(pressure, .0001, .063) : 0;
  const unit = Math.sqrt(gravity * scale / (9.81 * (1 + .065 * pressure)));
  const outlets = vent.outlets.map(([u, v]) => ({
    x: u - x, z: v - z, y: Math.max(field.heightAt(u, v), spec.water.level) - y, force: .56 + .44 * wind(),
  }));
  const reduced = prefersReducedMotion();
  const particles = Array.from({ length: vent.family === 2 ? 768 : 432 }, (_, i) => {
    const source = outlets[i % outlets.length];
    const angle = wind() * Math.PI * 2;
    const launch = speed * unit * source.force;
    const vy = launch * (.31 + .81 * wind());
    const radial = launch * spread * (.08 + wind() ** 1.5);
    return { source, vx: radial * Math.cos(angle), vz: radial * Math.sin(angle), vy, life: 2 * vy / gravity, phase: wind() };
  });
  const map = puff();
  const hot = cloud(root, map, particles.length, 11 * scale, false);
  const smoke = entrainment ? cloud(root, map, 96, 225 * scale, true) : null;
  const look = smoke ? { tint: ev.tint, vis: ev.vis } : {};
  return {
    look,
    step(ship, at, dt, age) {
      const state = eruptionState(age);
      const t = reduced ? 7 : age;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const elapsed = (t + p.phase * p.life) % p.life;
        const birth = t - elapsed;
        const heat = 1 - elapsed / p.life;
        const active = birth < 0 ? 0 : 1 - smooth(birth, 22, 29);
        hot.pos.setXYZ(i, p.source.x + elapsed * p.vx, p.source.y + elapsed * (p.vy - .5 * gravity * elapsed), p.source.z + elapsed * p.vz);
        hot.rgba.setXYZW(i, 3.1, .12 + heat * 1.6, .22 * heat, heat * active);
        if (smoke && i < smoke.pos.count) {
          const a = (t * .045 + p.phase) % 1;
          const radius = (18 + a * 112) * scale;
          smoke.pos.setXYZ(i, p.source.x + radius * (Math.cos(i) + drift * a), p.source.y + a * column * 1000 * scale, p.source.z + Math.sin(i) * radius);
          smoke.rgba.setXYZW(i, .072, .054, .048, a * 22 < t ? .43 * (1 - a) : 0);
        }
      }
      const px = x - at[0], py = y - at[1], pz = z - at[2];
      const pulse = reduced ? 0 : state.blast;
      hot.draw(px, py, pz, state.jet * (.71 + .29 * pulse));
      smoke?.draw(px, py, pz, state.intensity * entrainment * ash);
      look.flash = pulse * .09;
    },
    dispose() {
      hot.dispose();
      smoke?.dispose();
      map.dispose();
    },
  };
}
