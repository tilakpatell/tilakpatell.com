// What a common room’s windows look out on (docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): the view from where the room
// really is. Drawn along the ray from the eye, as the Great Hall’s ceiling
// is (../ceiling.js), so it is distance and holds still as you walk past
// the glass: the sky by the hour (skyAt’s colours, the sun or the moon, the
// stars), the Highlands as a ridge all round, nearer hills under it, and
// below the horizon the grounds and, in the directions it lies, the Black
// Lake with the sky in it. The room’s frame is the world’s (+z toward the
// lake, the castle on its north shore), so a tower’s south windows are the
// lake’s. One material a room; a window is a plane of it set in the wall.
//
// (The two rooms at or under the ground, Hufflepuff’s and Slytherin’s, have views of their own: the
// grass at the sill, the lake through the glass.)
//
//   VIEWS: { [room]: { height, lake: [az0, az1] (azimuth atan2(x, z) the lake fills), forest: [az0, az1], hills } }
//   viewAt(room, hour) → the uniforms’ values (pure: the tests read it)
//   createView(room, { hour }) → { material, pane(w, h, at, ry) → mesh, set({ hour }), dispose() }
//   paintGrass(size, { day }) → canvas: the grass at a window at the ground’s level (Hufflepuff’s), in a browser

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { atan, cameraPosition, clamp, dot, float, floor, fract, hash, length, max, mix, mx_fractal_noise_float, normalize, positionWorld, pow, sin, smoothstep, time, uniform, vec2, vec3 } from 'three/tsl';
import { skyAt } from '../ceiling';

// (height: metres over the ground outside the window, from the castle’s plan: world/castle/plan.js)
export const VIEWS = {
  gryffindor: { height: 54, lake: [-1.1, 1.0], forest: [-2.6, -1.5], hills: 0.6 },
  ravenclaw: { height: 66, lake: [-0.7, 1.3], forest: [-2.2, -1.2], hills: 0.9 },
};

export function viewAt(room, hour = 21) {
  const v = VIEWS[room] ?? VIEWS.gryffindor;
  const s = skyAt(hour);
  // the horizon dips with height: the far ground is below eye level from a tower
  const dip = -Math.atan(Math.max(0, v.height) / 900);
  return { ...v, dip, sky: s };
}

export function createView(room, { hour = 21 } = {}) {
  const v0 = viewAt(room, hour);
  const u = {
    zenith: uniform(new THREE.Color(...v0.sky.zenith)),
    horizon: uniform(new THREE.Color(...v0.sky.horizon)),
    sunDir: uniform(new THREE.Vector3(...v0.sky.sun.dir)),
    sunColour: uniform(new THREE.Color(...v0.sky.sun.colour)),
    up: uniform(v0.sky.sun.up),
    moonDir: uniform(new THREE.Vector3(...v0.sky.moon.dir).normalize()),
    stars: uniform(v0.sky.stars),
    dip: uniform(v0.dip),
    lake0: uniform(v0.lake[0]),
    lake1: uniform(v0.lake[1]),
    forest0: uniform(v0.forest[0]),
    forest1: uniform(v0.forest[1]),
    hills: uniform(v0.hills),
  };
  const m = new MeshBasicNodeMaterial({ fog: false });
  m.userData.noHouse = true;
  const d = normalize(positionWorld.sub(cameraPosition));
  const az = atan(d.x, d.z);
  const el = d.y;
  const lit = u.up.mul(0.85).add(0.15);
  // the sky
  const e = clamp(el.sub(u.dip), 0, 1);
  let sky = mix(u.horizon, u.zenith, smoothstep(0.0, 0.6, e));
  const sd = max(dot(d, u.sunDir), 0);
  sky = sky.add(u.sunColour.mul(pow(sd, 700).mul(6).add(pow(sd, 10).mul(0.3))).mul(u.up));
  const md = max(dot(d, u.moonDir), 0);
  sky = sky.add(vec3(0.92, 0.92, 0.86).mul(smoothstep(0.9995, 0.9997, md).mul(2)).add(vec3(0.4, 0.45, 0.6).mul(pow(md, 120).mul(0.2))).mul(u.up.oneMinus()));
  const p = d.mul(150);
  const cell = floor(p);
  const h = hash(cell.x.add(1000).add(cell.y.add(1000).mul(73)).add(cell.z.add(1000).mul(5501)));
  const star = smoothstep(0.985, 1, h).mul(smoothstep(0.24, 0.0, length(fract(p).sub(0.5)))).mul(sin(time.mul(h.mul(3).add(1)).add(h.mul(40))).mul(0.35).add(0.75));
  sky = sky.add(vec3(star).mul(u.stars).mul(1.4));
  // the Highlands: a far ridge, hazed into the sky, snow on its tops; a nearer, darker one under it
  const ridgeN = mx_fractal_noise_float(vec2(az.mul(2.2), 3.1), 4).mul(0.5).add(0.5);
  const ridge = u.dip.add(float(0.018).add(ridgeN.mul(0.07)).mul(u.hills.mul(0.6).add(0.4)));
  const nearN = mx_fractal_noise_float(vec2(az.mul(5.1), 8.7), 3).mul(0.5).add(0.5);
  const near = u.dip.add(nearN.mul(0.035).mul(u.hills)).sub(0.004);
  const haze = mix(u.horizon, u.zenith, 0.25);
  const rock = mix(vec3(0.16, 0.18, 0.22), vec3(0.36, 0.4, 0.46), smoothstep(-0.2, 0.25, mx_fractal_noise_float(vec2(az.mul(40), el.mul(300)), 3)));
  const snow = smoothstep(ridge.sub(0.012), ridge.sub(0.002), el).mul(ridgeN.mul(1.6).sub(0.7).max(0));
  const far = mix(mix(rock.mul(lit), vec3(0.85, 0.88, 0.92).mul(lit), snow), haze, 0.55);
  const hill = mix(vec3(0.12, 0.17, 0.1), vec3(0.2, 0.22, 0.16), nearN).mul(lit).mul(0.9);
  // the ground below: the lawns, the forest’s dark, the lake with the sky in it and the light moving on it
  const inside = (a, b) => smoothstep(a.sub(0.06), a.add(0.06), az).mul(smoothstep(b.add(0.06), b.sub(0.06), az));
  const lake = inside(u.lake0, u.lake1);
  const forest = inside(u.forest0, u.forest1);
  const down = clamp(u.dip.sub(el).mul(6), 0, 1); // 0 at the horizon, 1 looking well down
  const grass = mix(vec3(0.16, 0.24, 0.12), vec3(0.24, 0.3, 0.16), mx_fractal_noise_float(vec2(az.mul(30), el.mul(60)), 3).mul(0.5).add(0.5));
  const trees = vec3(0.06, 0.1, 0.07).mul(mx_fractal_noise_float(vec2(az.mul(90), el.mul(160)), 2).mul(0.3).add(0.8));
  const glint = smoothstep(0.55, 0.9, mx_fractal_noise_float(vec2(az.mul(60).add(time.mul(0.05)), el.mul(400)), 2).mul(0.5).add(0.5));
  const water = mix(u.horizon.mul(0.7), vec3(0.04, 0.08, 0.1), down.mul(0.6)).add(u.sunColour.mul(glint).mul(0.18).mul(u.up)).add(vec3(0.4, 0.45, 0.55).mul(glint).mul(0.06));
  let ground = mix(grass.mul(lit), trees.mul(lit), forest);
  ground = mix(ground, water, lake);
  ground = mix(haze, ground, smoothstep(0.0, 0.25, down));
  // put together, nearest first
  let col = sky;
  col = mix(col, far, smoothstep(ridge.add(0.001), ridge.sub(0.001), el));
  col = mix(col, hill, smoothstep(near.add(0.001), near.sub(0.001), el));
  col = mix(col, ground, smoothstep(u.dip.sub(0.002), u.dip.sub(0.006), el));
  m.colorNode = col;

  const geos = [];
  return {
    material: m,
    // a window’s glass: a plane w × h, its foot’s middle at `at`, facing into the room along ry
    pane(w, h, at, ry = 0) {
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(...at);
      mesh.rotation.y = ry;
      return mesh;
    },
    set({ hour } = {}) {
      if (hour == null) return;
      const s = skyAt(hour);
      u.zenith.value.setRGB(...s.zenith);
      u.horizon.value.setRGB(...s.horizon);
      u.sunDir.value.set(...s.sun.dir);
      u.sunColour.value.setRGB(...s.sun.colour);
      u.up.value = s.sun.up;
      u.moonDir.value.set(...s.moon.dir).normalize();
      u.stars.value = s.stars;
    },
    dispose() {
      for (const g of geos) g.dispose();
      m.dispose();
    },
  };
}

// the grass at a round window, seen from just under it: blades and dandelions against the sky, a bee
export function paintGrass(size = 512, { day = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, day > 0.3 ? '#a8cff0' : '#1a2440');
  sky.addColorStop(1, day > 0.3 ? '#f4f0d0' : '#3a3a50');
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);
  let a = 9;
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 240; i++) {
    const x = rnd() * size;
    const h = size * (0.3 + rnd() * 0.5);
    g.strokeStyle = `hsl(${95 + rnd() * 25},${day > 0.3 ? 55 : 25}%,${(day > 0.3 ? 26 : 10) + rnd() * 18}%)`;
    g.lineWidth = 2 + rnd() * 5;
    g.beginPath();
    g.moveTo(x, size);
    g.quadraticCurveTo(x + (rnd() - 0.5) * 50, size - h * 0.5, x + (rnd() - 0.5) * 70, size - h);
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const x = rnd() * size;
    const y = size * (0.3 + rnd() * 0.35);
    g.strokeStyle = '#4a7a2a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, size);
    g.lineTo(x + (rnd() - 0.5) * 20, y);
    g.stroke();
    g.fillStyle = day > 0.3 ? '#f2c81a' : '#8a7a2a';
    for (let k = 0; k < 14; k++) {
      g.beginPath();
      g.ellipse(x + Math.cos(k * 0.45) * 10, y + Math.sin(k * 0.45) * 10, 6, 2.5, k * 0.45, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}
