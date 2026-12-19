// The light that comes in at a tall window and hangs in the air of a hall: a few feathered sheets slanting from
// the glass to the floor along the same lean the window's pool of light lies on (parts/light.js createPools),
// additive and faint, streaked with slow dust. Cool silver-blue by night (the moon in the glass), warm by day.
// Every window of one height is one instanced draw of three sheets; nothing is done a frame but the clock.
//
//   createGodrays(spots, { lean }) → { group, set({ k, colour }), dispose() }
//     spots: [{ at: [x, y, z] (the window's foot), w, h, ry }]  (as createWindows'; local +z is into the room)
//     lean: metres along the floor a ray of the window's sill height lands per metre of its height (0.62)

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { mx_fractal_noise_float, mx_noise_float, positionLocal, pow, smoothstep, time, uniform, uv, vec3 } from 'three/tsl';

// three parallel sheets (x −0.3, 0, 0.3 of the window's width) in the window's unit frame (its height 1, its foot y 0)
function sheets(foot, lean) {
  const yb = foot + 0.12;
  const yt = foot + 0.95;
  const pos = [];
  const uvs = [];
  const idx = [];
  [-0.3, 0, 0.3].forEach((x, i) => {
    pos.push(x, yt, 0, x, yb, 0, x, 0, lean * yb, x, 0, lean * yt);
    uvs.push(1, 0, 0, 0, 0, 1, 1, 1);
    const o = i * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

export function createGodrays(spots, { lean = 0.62 } = {}) {
  const group = new THREE.Group();
  group.name = 'hogwarts:godrays';
  const uK = uniform(1);
  const uColour = uniform(new THREE.Color(0.38, 0.52, 0.95));
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  mat.userData.noHouse = true;
  const p = uv();
  // (bright where it leaves the glass and soft along its sides and where it meets the floor; feathered by noise,
  // its streaks drifting slowly down the beam)
  const across = smoothstep(0, 0.22, p.x).mul(smoothstep(1, 0.78, p.x));
  const along = pow(p.y.oneMinus(), 1.3).mul(smoothstep(1, 0.8, p.y)).mul(smoothstep(0, 0.04, p.y));
  const streak = mx_fractal_noise_float(vec3(p.x.mul(5), p.y.mul(1.6).sub(time.mul(0.05)), positionLocal.x.mul(9)), 3).mul(0.5).add(0.5);
  const dust = smoothstep(0.82, 1, mx_noise_float(vec3(p.x.mul(38), p.y.mul(30).add(time.mul(0.35)), positionLocal.x.mul(21).add(time.mul(0.1))))).mul(0.5);
  mat.colorNode = uColour.mul(across.mul(along).mul(pow(streak, 1.8).mul(1.5).add(dust)).mul(0.09)).mul(uK);
  const groups = new Map();
  for (const s of spots) {
    const key = `${s.at[1].toFixed(2)}:${s.h.toFixed(2)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const parts = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const list of groups.values()) {
    const h = list[0].h;
    const geo = sheets(list[0].at[1] / h, lean);
    // (the geometry is in the window's unit frame, its foot at the height of the sill: the instance is placed at the floor)
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry ?? 0);
      m4.compose(new THREE.Vector3(s.at[0], 0, s.at[2]), q, new THREE.Vector3(s.w, h, h));
      mesh.setMatrixAt(i, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    parts.push(mesh);
  }
  return {
    group,
    set({ k = uK.value, colour = null } = {}) {
      uK.value = k;
      if (colour) uColour.value.set(colour);
    },
    dispose() {
      for (const m of parts) {
        m.geometry.dispose();
        m.dispose?.();
      }
      mat.dispose();
      group.removeFromParent();
    },
  };
}
