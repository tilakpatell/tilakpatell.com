// What the museum is made of: the island's dark slabs, the plinths' veined
// marble, brass, the velvet each exhibit stands on and the cases' glass. The
// slabs and the velvet's nap are Poly Haven scans (public/dickansh/tex/,
// fetched by scripts/dickansh-textures.mjs; half-size copies for the low
// tier); the marble's veins, the brass's handling and the glass's sheen are
// painted here, small, because a turned plinth wants no slab joints and a
// pane of glass wants no scan at all.
//
// createMaterials({ renderer }) → { floor, marble, brass, inlay, velvet,
//   glass, own(material), environment(texture), ready, dispose }: each a
//   material ready to draw at once (flat colour) that takes its maps when
//   they arrive; `ready` settles then.
//
// The scene's environment is a lit room (./scene.js sets it, for the metal's
// sake), and three weighs a scene's environment the same for every material
// in it. So these take it as their own map instead (`environment`, called
// once the scene has one), each at its own strength: a floor or a plaque
// that mirrored the room's lamps at full wore them as white blots.
// `own(material)` adds a material made elsewhere (a clone) to that.

import * as THREE from 'three';
import { budget } from '../../lib/device';
import { loadTexture, sharpen, variant } from '../../lib/three/textures';
import { rng } from './textures';

const TEX = '/dickansh/tex';
export const FLOOR_REPEAT = 20; // slabs across the island: a scan is about 2.7 m of floor

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// cream marble, clouded, with grey and ochre veins wandering across it; it
// tiles (every stroke is drawn again one tile over), so a lathe's seam is no seam
function marbleTexture(N) {
  const [c, g] = canvas(N);
  const r = rng(41);
  g.fillStyle = '#efe9df';
  g.fillRect(0, 0, N, N);
  const wrapped = (draw) => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) draw(ox, oy);
  };
  for (let k = 0; k < 60; k++) {
    const x = r() * N;
    const y = r() * N;
    const rad = N * (0.08 + r() * 0.2);
    const tone = r() < 0.5 ? '120,110,104' : '214,196,160';
    wrapped((ox, oy) => {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      grd.addColorStop(0, `rgba(${tone},0.1)`);
      grd.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = grd;
      g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    });
  }
  g.lineCap = 'round';
  for (let k = 0; k < 26; k++) {
    // a vein: a walk mostly one way, wide and faint, then its fine dark core over it
    let x = r() * N;
    let y = r() * N;
    let a = r() * Math.PI * 2;
    const pts = [[x, y]];
    const steps = 10 + Math.floor(r() * 14);
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * N * 0.045;
      y += Math.sin(a) * N * 0.045;
      pts.push([x, y]);
    }
    const ochre = r() < 0.3;
    for (const [w, alpha] of [[N * 0.012, 0.07], [N * 0.004, 0.16], [N * 0.0014, 0.4]]) {
      g.strokeStyle = ochre ? `rgba(168,128,62,${alpha})` : `rgba(82,78,84,${alpha})`;
      g.lineWidth = w * (0.6 + r() * 0.8);
      wrapped((ox, oy) => {
        g.beginPath();
        pts.forEach(([px, py], i) => (i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
        g.stroke();
      });
    }
  }
  return c;
}

// brass that's been handled: its shine uneven in soft patches and fine
// scratches the way a cloth goes round it (roughness in green, as three reads it)
function brassTexture(N) {
  const [c, g] = canvas(N);
  const r = rng(17);
  g.fillStyle = 'rgb(0,196,255)';
  g.fillRect(0, 0, N, N);
  for (let k = 0; k < 90; k++) {
    const x = r() * N;
    const y = r() * N;
    const rad = N * (0.04 + r() * 0.14);
    const v = r() < 0.5 ? 140 : 255;
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        grd.addColorStop(0, `rgba(0,${v},255,0.22)`);
        grd.addColorStop(1, `rgba(0,${v},255,0)`);
        g.fillStyle = grd;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
  for (let k = 0; k < 700; k++) {
    g.strokeStyle = `rgba(0,${r() < 0.5 ? 120 : 255},255,${0.08 + r() * 0.14})`;
    g.lineWidth = 0.6 + r();
    const y = r() * N;
    const x = r() * N;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + N * (0.05 + r() * 0.3), y + (r() - 0.5) * 3);
    g.stroke();
  }
  return c;
}

// a pane of glass, as much as is seen of one: clear in the middle, a little
// green and solid where it's looked at through its own edge, two faint
// streaks of the room across it
function glassTexture(N) {
  const [c, g] = canvas(N);
  g.clearRect(0, 0, N, N);
  g.fillStyle = 'rgba(214,236,232,0.035)';
  g.fillRect(0, 0, N, N);
  const edge = N * 0.035;
  for (const [x0, y0, x1, y1] of [[0, 0, edge, 0], [N, 0, N - edge, 0], [0, 0, 0, edge], [0, N, 0, N - edge]]) {
    const grd = g.createLinearGradient(x0, y0, x1, y1);
    grd.addColorStop(0, 'rgba(150,214,196,0.5)');
    grd.addColorStop(1, 'rgba(150,214,196,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, N, N);
  }
  g.save();
  g.translate(N / 2, N / 2);
  g.rotate(-0.62);
  for (const [at, w, a] of [[-0.2, 0.1, 0.03], [-0.02, 0.02, 0.022]]) {
    const grd = g.createLinearGradient(at * N - w * N, 0, at * N + w * N, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, `rgba(255,255,255,${a})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(-N, -N, N * 2, N * 2);
  }
  g.restore();
  return c;
}

export function createMaterials({ renderer }) {
  const small = budget().tier === 'low';
  const made = [];
  const keep = (x) => (made.push(x), x);
  const painted = (c, opts) => sharpen(keep(new THREE.CanvasTexture(c)), { renderer, ...opts });
  const scan = (set, map, opts) => loadTexture(variant(`${TEX}/${set}/${map}.webp`, '-sm', small), { renderer, color: map === 'color', wrap: true, ...opts });

  // the floor: the slabs stained near black and honed, not polished (the
  // scan's own roughness, about a half): a polished floor seen low across
  // it throws the key lamp back as a white sheet a third of the island wide
  const floor = keep(new THREE.MeshStandardMaterial({ color: 0x1c1210, roughness: 1, metalness: 0, envMapIntensity: 0.5 }));
  const marble = keep(new THREE.MeshStandardMaterial({ color: 0xddd5c8, roughness: 0.32, envMapIntensity: 0.6 }));
  const brassMap = painted(brassTexture(small ? 128 : 256), { color: false, repeat: [3, 3] });
  const brass = keep(new THREE.MeshStandardMaterial({ color: 0xe2ac4c, metalness: 1, roughness: 0.52, roughnessMap: brassMap, envMapIntensity: 0.5 }));
  // the inlay lies in the floor: drawn a hair over it, and pulled toward the
  // eye in depth, since from the far side of the island a hair is less than
  // the depth buffer can tell apart
  const inlay = keep(new THREE.MeshStandardMaterial({ color: 0xe6b04a, metalness: 1, roughness: 0.6, roughnessMap: brassMap, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  const velvet = keep(new THREE.MeshPhysicalMaterial({ color: 0x3a060e, roughness: 0.95, envMapIntensity: 0.6, sheen: 0.6, sheenColor: new THREE.Color(0xb02a3c), sheenRoughness: 0.5 }));
  const glass = keep(
    new THREE.MeshPhysicalMaterial({ map: painted(glassTexture(256), { color: true }), color: 0xffffff, roughness: 0.14, metalness: 0, ior: 1.5, specularIntensity: 0.4, transparent: true, opacity: 1, envMapIntensity: 1, depthWrite: false, side: THREE.DoubleSide }),
  );
  marble.map = painted(marbleTexture(small ? 512 : 1024), { color: true, repeat: [2, 1] });

  const ready = Promise.all([
    Promise.all([scan('slab', 'color'), scan('slab', 'normal'), scan('slab', 'arm')]).then(([color, normal, arm]) => {
      for (const t of [color, normal, arm]) t.repeat.set(FLOOR_REPEAT, FLOOR_REPEAT);
      Object.assign(floor, { map: color, normalMap: normal, roughnessMap: arm, aoMap: arm });
      floor.color.set(0x3e2b27);
      floor.normalScale.set(0.9, 0.9);
      floor.needsUpdate = true;
    }),
    Promise.all([scan('velvet', 'normal'), scan('velvet', 'arm')]).then(([normal, arm]) => {
      for (const t of [normal, arm]) t.repeat.set(2, 2);
      Object.assign(velvet, { normalMap: normal, roughnessMap: arm });
      velvet.needsUpdate = true;
    }),
  ]).catch(() => {
    /* the flat colours will do */
  });

  const lit = [floor, marble, brass, inlay, velvet, glass];
  return {
    floor,
    marble,
    brass,
    inlay,
    velvet,
    glass,
    own(material) {
      lit.push(material);
      return material;
    },
    environment(texture) {
      for (const m of lit) {
        m.envMap = texture;
        m.needsUpdate = true;
      }
    },
    ready,
    // (the scans are lib/three/textures' cache's own: shared, and let go there)
    dispose() {
      for (const m of made) m.dispose();
    },
  };
}
