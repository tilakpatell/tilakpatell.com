// The Black Lake: one sheet of water at the loch’s level over its whole
// length, in the house’s light (the Road’s water.js read for a still loch:
// a peaty dark body, the sky coming back off it by Fresnel, the shallows
// paler and lit through to the stones, a wind’s ripple moving over it, a
// glint of the sun or the moon). Its sky is the sky’s own function
// (sky.js’s colourAt, along the reflected ray), so the water and the dome
// never disagree, stars and moon and all. On high it mirrors what stands
// over it (its own mirror, a half-size picture of the castle, the hills
// and the far ground, nothing else: those are on REFLECTED’s layer), broken
// by the ripple. How deep it stands is read off the ground map’s heights,
// so the strand fades the water out with no seam.
//
// The giant squid: once every few minutes one arm rises out of the water
// somewhere you could see it from the shore, curls and sinks back, a ring
// of ripples where it went (squidAt: pure, by the clock).
//
//   REFLECTED: the layer the reflection draws
//   createLake({ camera, sky, groundMap, tier, reflection }) → { mesh, target, squid, set(light, { wind, rain }),
//     reflect(renderer, scene, camera) (the mirror drawn: before the frame’s chain), update(dt), dispose }
//   squidAt(t) → { up: 0…1, spot: [x, z], turn, cycle } | null (t seconds of the world)
//   SQUID_SPOTS, SQUID_EVERY

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshLambertNodeMaterial } from 'three/webgpu';
import { Fn, cameraPosition, dot, float, length, mat2, max, mix, normalize, positionWorld, pow, reflect, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { DROWNED, HALF, LAKE } from './terrain';
import { cutFrom, mirrorDue, waterPoints, waterSeen } from '../rules/mirror';

export const REFLECTED = 2;
export const SQUID_EVERY = 170; // s between the arm’s risings
const SQUID_UP = 16; // s it is out of the water
// where it rises: out from the boathouse under the castle, off the end rock,
// in the middle of the long water, up the arm toward the station
export const SQUID_SPOTS = [
  [-40, 150],
  [-150, 168],
  [60, 280],
  [-260, 300],
  [470, 60],
];

export function squidAt(t) {
  const cycle = Math.floor(t / SQUID_EVERY);
  const into = t - cycle * SQUID_EVERY - (SQUID_EVERY - SQUID_UP - 20);
  if (into < 0 || into > SQUID_UP) return null;
  const spot = SQUID_SPOTS[(cycle * 3 + 1) % SQUID_SPOTS.length];
  const k = into / SQUID_UP;
  // (up over three seconds, held curling, down over four)
  const up = Math.min(1, into / 3, (SQUID_UP - into) / 4);
  return { up: up * up * (3 - 2 * up), k, spot, turn: cycle * 2.4, cycle };
}

// The lake’s mirror: the camera turned over the water’s plane, what is on
// REFLECTED’s layer drawn from there into a picture half the screen’s size,
// the near side of the water cut away by an oblique near plane (Lengyel’s,
// as three’s reflector has it), read back at the water’s position in that
// camera’s view, including on frames that reuse its picture. Its own picture and its own texture node, set once: three’s
// reflector node swaps its node’s texture as it draws, and on the world
// runtime’s chain the water went on sampling the empty picture it started with.
// The water’s ripple as a picture, made once: a height that tiles (every
// wave a whole number of cycles across it, the crests a little sharp, as
// wind draws them) and its two slopes beside it. The water read its ripple
// from twelve evaluations of a noise a pixel, more than anything else in
// the frame when the lake fills the view; two reads of this, at two sizes
// sliding across one another, give the same broken surface, and a far
// stretch of water takes its smaller copies and does not glitter.
//   rippleData(size) → Uint8Array RGBA: slope along x, slope along z (0.5: level), height, 255
const WAVES = [
  [3, 1, 1],
  [-2, 4, 0.8],
  [5, -3, 0.55],
  [7, 6, 0.36],
  [-9, 4, 0.3],
  [11, -8, 0.2],
  [13, 9, 0.16],
  [-17, 5, 0.12],
  [19, -14, 0.08],
];
export function rippleData(size = 256) {
  const h = new Float32Array(size * size);
  let top = 0;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let v = 0;
      WAVES.forEach(([kx, kz, amp], n) => {
        const a = ((kx * i + kz * j) / size) * Math.PI * 2 + n * 1.7;
        // (half a smooth swell, half a crest that comes to an edge)
        v += amp * (0.5 * Math.sin(a) + 0.5 * (1 - 2 * Math.abs(Math.sin(a * 0.5 + n))));
      });
      h[j * size + i] = v;
      top = Math.max(top, Math.abs(v));
    }
  const at = (i, j) => h[((j + size) % size) * size + ((i + size) % size)] / top;
  const px = new Uint8Array(size * size * 4);
  const K = size / 34; // (a slope of one a full swing of the byte)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      const sx = (at(i + 1, j) - at(i - 1, j)) * K;
      const sz = (at(i, j + 1) - at(i, j - 1)) * K;
      px[k] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + 0.5 * sx)));
      px[k + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + 0.5 * sz)));
      px[k + 2] = Math.round(255 * (0.5 + 0.5 * at(i, j)));
      px[k + 3] = 255;
    }
  return px;
}
function createRipple(size = 256) {
  const t = new THREE.DataTexture(rippleData(size), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const TURN = mat2(0.8, -0.6, 0.6, 0.8);
const BACK = mat2(0.8, 0.6, -0.6, 0.8); // (TURN’s other way: a turned read’s slope put back in the world’s frame)

function createMirror({ scale = 0.5 } = {}) {
  const target = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true });
  const map = texture(target.texture);
  const projection = uniform(new THREE.Matrix4());
  // Leave a border in the capture for ripples and small camera turns between
  // frames. Its render target keeps the same dimensions and refresh rate.
  const guardBand = new THREE.Matrix4().makeScale(0.85, 0.85, 1);
  const cam = new THREE.PerspectiveCamera();
  cam.layers.set(REFLECTED);
  const size = new THREE.Vector2();
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const rot = new THREE.Matrix4();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const row = new THREE.Vector4();
  const inv = new THREE.Matrix4();
  const N = new THREE.Vector3(0, 1, 0);
  const ON_WATER = new THREE.Vector3(0, LAKE, 0);
  return {
    map,
    projection,
    draw(renderer, scene, camera) {
      renderer.getDrawingBufferSize(size);
      const w = Math.max(1, Math.round(size.x * scale));
      const h = Math.max(1, Math.round(size.y * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      // the eye and where it looks, turned over the plane y = LAKE
      eye.setFromMatrixPosition(camera.matrixWorld);
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(eye);
      cam.position.set(eye.x, 2 * LAKE - eye.y, eye.z);
      cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N);
      cam.lookAt(look.x, 2 * LAKE - look.y, look.z);
      cam.near = camera.near;
      cam.far = camera.far;
      // (the main camera’s depth and coordinates, so the renderer never makes this projection again over ours)
      cam.coordinateSystem = camera.coordinateSystem;
      cam._reversedDepth = camera.reversedDepth;
      cam.updateMatrixWorld();
      cam.projectionMatrix.multiplyMatrices(guardBand, camera.projectionMatrix);
      // the near plane laid along the water, so nothing under it is drawn:
      // the third row made the fourth’s at the near plane’s depth plus the
      // water’s plane, scaled so the frustum’s far corner stays on the far
      // plane (Lengyel’s, for any depth: a reversed buffer’s near is 1)
      plane.setFromNormalAndCoplanarPoint(N, ON_WATER).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      const reversed = camera.reversedDepth === true;
      const nearZ = reversed ? 1 : camera.coordinateSystem === THREE.WebGPUCoordinateSystem ? 0 : -1;
      const farZ = reversed ? 0 : 1;
      inv.copy(cam.projectionMatrix).invert();
      q.set(Math.sign(clip.x), Math.sign(clip.y), farZ, 1).applyMatrix4(inv);
      row.set(e[3], e[7], e[11], e[15]);
      const a = ((farZ - nearZ) * row.dot(q)) / clip.dot(q);
      e[2] = nearZ * row.x + a * clip.x;
      e[6] = nearZ * row.y + a * clip.y;
      e[10] = nearZ * row.z + a * clip.z;
      e[14] = nearZ * row.w + a * clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const was = renderer.getRenderTarget();
      const mrt = renderer.getMRT?.() ?? null;
      const clear = renderer.autoClear;
      renderer.setMRT?.(null);
      renderer.setRenderTarget(target);
      renderer.autoClear = true;
      try {
        renderer.render(scene, cam);
        projection.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      } finally {
        renderer.setRenderTarget(was);
        renderer.setMRT?.(mrt);
        renderer.autoClear = clear;
      }
    },
    dispose() {
      target.dispose();
    },
  };
}

// The glint on the water: the sun’s path while it is up, the moon’s once it
// is down and the moon is up. Each comes up from nothing (the sun’s as it
// rises from the horizon, the moon’s as the sun goes under and as the moon
// clears it): the moon’s once came on whole the moment the sun was down,
// and the water’s light jumped at sunset. Pure: { k, moon }.
const ease = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
export function glintOf(light) {
  const el = light.sun.el;
  const clear = 1 - (light.cloud ?? 0) * 0.85;
  const moon = el < 0 && light.moon?.el > 0;
  const k = moon ? 0.6 * ease(-el / 0.1) * ease(light.moon.el / 0.05) : el > 0 ? Math.min(1, Math.max(0, Math.sin(el)) * 4) : 0;
  return { k: clear * k, moon };
}

// (the deep a dark green-blue, not black: at night, lit only by the lifted dark, a near-black deep read as a hole
// in the picture, the boats on nothing; the peat still in it, warmer than open sea)
const DEEP = new THREE.Color(0.012, 0.036, 0.05);
const BODY = new THREE.Color(0.022, 0.066, 0.078);
const SHALLOW = new THREE.Color(0.115, 0.155, 0.116);

export function createLake({ camera = null, sky = null, groundMap = null, land = null, tier = 'high', reflection = tier === 'high' || tier === 'ultra' } = {}) {
  // The lake is flat. Its shore, ripples and reflected light are resolved per pixel
  // on every tier, so the same coarse sheet serves the boat ride and the shore.
  const x0 = -1400;
  const x1 = 700;
  const z0 = -600;
  const z1 = 700;
  const span = 100;
  const geometry = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.round((x1 - x0) / span), Math.round((z1 - z0) / span));
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((x0 + x1) / 2, LAKE, (z0 + z1) / 2);

  const u = {
    uTime: uniform(0),
    uWind: uniform(new THREE.Vector2(0.7, 0.4)),
    uRough: uniform(0.35),
    uLight: uniform(1),
    uSun: uniform(new THREE.Vector3(0, 1, 0)),
    uSunCol: uniform(new THREE.Color(1, 0.9, 0.8)),
    uGlint: uniform(1),
    uMirror: uniform(0), // (0: the mirror’s picture let go of, under the pace; the sky’s colour in its place)
  };
  const rippleMap = createRipple();
  const ripple = texture(rippleMap);
  // Readable by the lamp reflections too. The coordinates and clocks belong
  // to the water, so a moving lamp lights the wave passing underneath it.
  const drift = u.uWind.mul(u.uTime);
  const surface = positionWorld.xz;
  const r1 = ripple.sample(surface.mul(1 / 17).add(drift.mul(0.021)));
  const r2 = ripple.sample(TURN.mul(surface).mul(1 / 5.3).sub(drift.mul(0.052)));
  const mirror = reflection ? createMirror() : null;
  // (where the water is, for whether the mirror has anything to show this frame: rules/mirror.js)
  const water = mirror && land ? waterPoints((x, z) => land.heightAt(x, z), { x0, x1, z0, z1, level: LAKE }) : null;
  const view = new THREE.Frustum();
  const viewM = new THREE.Matrix4();
  let frame = 0;
  const eyePos = new THREE.Vector3();
  const eyeDir = new THREE.Vector3();
  const eyeNow = { at: [0, 0, 0], dir: [0, 0, -1] };
  let eyeDrawn = null; // (where the eye was when the mirror was last drawn)
  let mirroring = true;
  const drawn = { frames: 0, mirrors: 0 };

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const colour = Fn(() => {
    const p = positionWorld.xz;
    // the ripple: two drifting noises on the wind, their slopes the normal’s tilt
    // two reads of the ripple, a broad one going with the wind and a fine one turned across it going
    // against, and a third, very broad and slow, for where the wind is on the water and where it is not
    // (cat’s paws: a loch is ruffled in patches, glass between them, and the glass is where the castle stands in it)
    const gust = smoothstep(0.38, 0.66, ripple.sample(BACK.mul(p).mul(1 / 210).add(drift.mul(0.0016))).z);
    // (and a third, fine and quick, close in: the wind's small crests, crisp normals underfoot, gone by a hundred metres)
    const near = smoothstep(150, 12, length(cameraPosition.sub(positionWorld)));
    const r3 = ripple.sample(BACK.mul(p).mul(1 / 1.9).add(drift.mul(0.11)).add(vec2(0.37, 0.61)));
    const r4 = ripple.sample(TURN.mul(p).mul(1 / 0.83).sub(drift.mul(0.17)));
    const fine = r3.xy.sub(0.5).mul(0.9).add(BACK.mul(r4.xy.sub(0.5)).mul(0.5)).mul(near.mul(mix(0.35, 1, gust)));
    const slope = r1.xy.sub(0.5).add(BACK.mul(r2.xy.sub(0.5)).mul(0.7)).mul(mix(0.16, 0.62, gust)).add(fine.mul(0.3)).toVar();
    const sx = slope.x;
    const sz = slope.y;
    const toEye = cameraPosition.sub(positionWorld);
    const dist = length(toEye);
    // (calmer far off: the ripple would only sparkle in the pixels, and a far loch is a mirror)
    const rough = u.uRough.mul(float(1).sub(smoothstep(60, 600, dist).mul(0.75)));
    const n = normalize(vec3(sx.mul(rough).negate(), 1, sz.mul(rough).negate()));
    const view = normalize(toEye);
    const fres = pow(max(dot(n, view), 0).oneMinus(), 5).mul(0.92).add(0.06);
    const r = reflect(view.negate(), n);
    // (the sky the water gives back: on high the mirror’s picture has it, clouds and all, so the sum
    // behind it is the plain one; without a mirror the clouded one, but on low)
    const up = vec3(r.x, max(r.y, 0.02), r.z);
    const skyCol = !sky ? mix(vec3(0.4, 0.45, 0.5), vec3(0.2, 0.35, 0.6), r.y) : mirror || tier === 'low' ? sky.plainAt(up) : sky.colourAt(up);
    let above = skyCol;
    if (mirror) {
      // (the mirror’s picture, shifted by the ripple: the castle’s lights break into streaks down the water)
      // On high the picture can be one frame old. Project each point on the lake
      // into the capture that owns it so a camera pan keeps the bank in place.
      const clip = varying(mirror.projection.mul(vec4(positionWorld, 1)), 'vLakeMirrorClip');
      const uv = clip.xy.div(clip.w.max(0.001)).mul(vec2(0.5, -0.5)).add(0.5);
      const sampleAt = uv.add(vec2(sx.mul(0.4), sz).mul(rough).mul(0.05));
      const m = mirror.map.sample(sampleAt);
      // Newly revealed water can fall outside the previous picture. Let the sky
      // take over at its edge before the sampler stretches the last texel.
      const border = sampleAt.sub(0.5).abs();
      const coverage = smoothstep(0.485, 0.5, border.x.max(border.y)).oneMinus().mul(smoothstep(0.001, 0.05, clip.w));
      // (a peaty loch gives back four fifths of what stands over it, its colour a little drained; but a light
      // whole and in its own colour, a lit window or a lantern a warm streak down the water, not a grey smudge)
      const lum = dot(m.rgb, vec3(0.2126, 0.7152, 0.0722));
      const back = mix(vec3(lum), m.rgb, 0.8).mul(0.8).add(m.rgb.mul(smoothstep(0.25, 0.8, lum)).mul(1.4));
      // (the lit windows' amber broken into shimmering vertical streaks: taps of the picture drawn out down the
      // water, only what is bright and warm, each shaken by the ripple, so the castle's lights and the boathouse's
      // lamp glitter in the loch and do not smudge)
      let amber = vec3(0);
      if (tier === 'high' || tier === 'ultra')
        for (const k of [0.01, 0.023, 0.04]) {
          const t = mirror.map.sample(sampleAt.add(vec2(sx.mul(0.03).add(r2.z.sub(0.5).mul(0.012)), k)));
          const l2 = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722));
          amber = amber.add(t.rgb.mul(smoothstep(0.3, 0.95, l2)).mul(vec3(1.2, 0.9, 0.55)).mul(0.5 / (1 + k * 40)));
        }
      above = mix(skyCol, back, m.a.clamp(0, 1).mul(coverage).mul(u.uMirror)).add(amber.mul(coverage).mul(u.uMirror).mul(smoothstep(0.85, 0.55, u.uLight)));
    }
    // how deep it stands, from the ground map (none known past the ground: deep)
    const inside = p.x.greaterThan(-HALF).and(p.x.lessThan(HALF)).and(p.y.greaterThan(-HALF)).and(p.y.lessThan(HALF));
    const ground = groundMap ? groundMap.groundHeight(p) : float(-20);
    const depth = inside.select(float(LAKE).sub(ground), float(20));
    const body = mix(vec3(SHALLOW.r, SHALLOW.g, SHALLOW.b), mix(vec3(BODY.r, BODY.g, BODY.b), vec3(DEEP.r, DEEP.g, DEEP.b), smoothstep(3, 14, depth)), smoothstep(0.15, 2.2, depth)).mul(u.uLight.max(0.6));
    const glint = u.uSunCol.mul(pow(max(dot(r, u.uSun), 0), 300).mul(u.uGlint).mul(6));
    // Wind ruffles reflect a broader patch of sky than the glass between them.
    // The ripple samples already in hand carry the small crests through the foreground.
    const face = dot(slope, u.uSun.xz).mul(rough);
    const crest = smoothstep(0.50, 0.74, r1.z.mul(0.65).add(r2.z.mul(0.35)));
    const sheen = gust.mul(crest).mul(face.add(0.11).max(0)).mul(smoothstep(22, 220, dist).oneMinus());
    const c = mix(body, above, fres).add(glint).add(skyCol.mul(sheen).mul(0.52)).toVar();
    // Advancing and receding crests trace short, broken runs along the actual
    // depth contour. Let the stones show through the first metre of water.
    const waveDepth = depth.add(r1.z.sub(0.5).mul(0.34));
    const edge = smoothstep(0.025, 0.18, waveDepth.sub(0.16).abs()).oneMinus();
    const lap = edge.mul(smoothstep(0.40, 0.68, r2.z)).mul(smoothstep(18, 90, dist).oneMinus());
    c.assign(mix(c, vec3(0.57, 0.66, 0.63).mul(u.uLight), lap.mul(0.56)));
    // the shore's foam: broken, lacy rims of white where the ripple meets the stones, thickest along the talus and the
    // boathouse's edge, trailing off into the water over its first couple of metres
    const lace = smoothstep(0.4, 0.62, r3.z.mul(0.6).add(r2.z.mul(0.4)).add(r1.z.mul(0.15)).sub(waveDepth.mul(0.22)));
    const rim = smoothstep(0.0, 0.1, depth).mul(smoothstep(0.55, 0.12, waveDepth));
    const foam = rim.mul(lace).mul(smoothstep(90, 20, dist).mul(0.8).add(0.2));
    c.assign(mix(c, vec3(0.8, 0.84, 0.82).mul(u.uLight.max(0.35)), foam.mul(0.75)));
    const absorption = mix(0.23, 0.94, smoothstep(0.08, 1.8, depth));
    let alpha = smoothstep(0, 0.15, depth).mul(mix(absorption, float(0.98), fres.max(lap.mul(0.65)).max(foam.mul(0.9))));
    // (on low the water is whole from two metres down: the ground under DROWNED is not drawn there, terrain.js)
    if (tier === 'low') alpha = mix(alpha, float(1), smoothstep(DROWNED - 1.6, DROWNED - 1, depth));
    return vec4(c, alpha);
  });
  material.colorNode = colour();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'hogwarts:lake';
  mesh.renderOrder = 1;
  const target = null;

  // the squid’s arm: a tapered tube along a curl, rising and sinking at its spot, and its ring of ripples
  const squid = new THREE.Group();
  squid.name = 'hogwarts:squid';
  squid.visible = false;
  const armMat = new MeshLambertNodeMaterial({ color: 0x2c2430 });
  const curl = (k) => {
    // (the arm’s line at curl k: straight up out of the water, its last third curling over)
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const s = i / 10;
      const bend = Math.max(0, s - 0.45) * (1.6 + k * 1.4);
      pts.push(new THREE.Vector3(Math.sin(bend) * 2.2 * s, s * 7.5 - Math.max(0, s - 0.6) * k * 2.2, 0));
    }
    return new THREE.CatmullRomCurve3(pts);
  };
  const taper = (g) => {
    // (the tube from thick at the water to a point at the tip, read along its length)
    const pos = g.attributes.position;
    const segs = g.parameters.tubularSegments;
    const radial = g.parameters.radialSegments + 1;
    const path = g.parameters.path;
    const centre = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      path.getPointAt(i / segs, centre);
      const k = 1 - (i / segs) * 0.92;
      for (let j = 0; j < radial; j++) {
        const v = i * radial + j;
        pos.setXYZ(v, centre.x + (pos.getX(v) - centre.x) * k, centre.y + (pos.getY(v) - centre.y) * k, centre.z + (pos.getZ(v) - centre.z) * k);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };
  const arm = new THREE.Mesh(taper(new THREE.TubeGeometry(curl(0.5), 28, 0.75, 10, false)), armMat);
  squid.add(arm);
  const ringMat = new MeshBasicNodeMaterial({ color: 0xaab4b8, transparent: true, opacity: 0, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.2, 40).rotateX(-Math.PI / 2), ringMat);
  ring.position.y = 0.05;
  squid.add(ring);
  let t = 0;
  let lastCycle = -1;

  return {
    mesh,
    // A small light breaks across the short ripples within the longer swell.
    lampCrest: smoothstep(0.37, 0.63, r2.z.mul(0.75).add(r1.z.mul(0.25))),
    target,
    mirror,
    // (frames asked for and mirrors drawn, for the checks)
    drawn,
    // the mirror kept or let go of (the pace’s, through grounds.lower)
    mirrored(on) {
      if (on === mirroring) return;
      mirroring = on;
      eyeDrawn = null;
      u.uMirror.value = 0;
    },
    squid,
    set(light, { wind = 0.3, rain = 0 } = {}) {
      const { az, el, colour: c } = light.sun;
      const up = Math.max(0, Math.sin(el));
      u.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      u.uSunCol.value.setRGB(c[0], c[1], c[2]);
      // (the moon’s path on the water at night, where the sun’s glint was)
      const g = glintOf(light);
      if (g.moon) {
        u.uSun.value.set(Math.sin(light.moon.az) * Math.cos(light.moon.el), Math.sin(light.moon.el), Math.cos(light.moon.az) * Math.cos(light.moon.el));
        u.uSunCol.value.setRGB(0.5, 0.56, 0.7).multiplyScalar(light.moon.phase);
      }
      u.uGlint.value = g.k;
      u.uLight.value = Math.min(1.2, 0.3 + (light.ambient ?? 0.3) * 1.1 + up * 0.6);
      u.uRough.value = 0.22 + wind * 0.5 + rain * 0.3;
    },
    // the mirror’s picture for this frame, drawn before the frame’s chain (the module’s draw calls it)
    reflect(renderer, scene, cam = camera) {
      if (!mirror || !renderer || !cam || !mirroring) return;
      drawn.frames += 1;
      // (only with water in view, and on high every other frame: the picture kept from the last)
      cam.updateMatrixWorld();
      view.setFromProjectionMatrix(viewM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
      // (the eye where it is now, and whether it has jumped since the picture kept was drawn: a cut)
      eyeNow.at = cam.getWorldPosition(eyePos).toArray(eyeNow.at);
      eyeNow.dir = cam.getWorldDirection(eyeDir).toArray(eyeNow.dir);
      const seen = mesh.visible && eyePos.y > LAKE && (!water || waterSeen(water, view.planes, { level: LAKE }));
      if (!seen) {
        eyeDrawn = null;
        u.uMirror.value = 0;
      }
      if (!mirrorDue(frame++, tier, seen, !cutFrom(eyeDrawn, eyeNow))) return;
      mirror.draw(renderer, scene, cam);
      drawn.mirrors += 1;
      u.uMirror.value = 1;
      eyeDrawn = { at: [...eyeNow.at], dir: [...eyeNow.dir] };
    },
    update(dt) {
      t += dt;
      u.uTime.value = t;
      const s = squidAt(t);
      squid.visible = Boolean(s);
      if (!s) return;
      if (s.cycle !== lastCycle) {
        lastCycle = s.cycle;
        squid.position.set(s.spot[0], LAKE, s.spot[1]);
        squid.rotation.y = s.turn;
      }
      // (out of the water by how far up it is, a slow curl and a sway while it’s held)
      arm.position.y = -7.8 * (1 - s.up);
      arm.rotation.z = Math.sin(t * 0.9) * 0.12;
      arm.rotation.x = Math.sin(t * 0.7 + 1) * 0.08;
      const r = 1 + s.k * 14;
      ring.scale.setScalar(r);
      ringMat.opacity = 0.45 * (1 - s.k) * Math.min(1, s.k * 8);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      rippleMap.dispose();
      arm.geometry.dispose();
      armMat.dispose();
      ring.geometry.dispose();
      ringMat.dispose();
      mirror?.dispose?.();
    },
  };
}
