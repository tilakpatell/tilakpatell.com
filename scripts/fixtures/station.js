/* global window, document, location, performance */
// One of the owner’s stations staged alone on the classic renderer
// (scripts/station-check.mjs shoots it): the site’s conversion of his
// reference station (src/components/universe/places/home/station/<id>/; &station=projects|home|experience, Projects unless said),
// under the reference’s own post chain (its main.js’s buildComposer: a clamp,
// GTAO, bloom, ACES, its grade) so a picture here is held against the
// reference’s own render of the same view, and under the site’s (the map’s
// film in place of ACES) to see what changes.
//   ?view=<a stop’s id: hangar|gpu|gameboy|devspace|oss|deck|ext, or a role’s>  or  @x,y,z,yaw,pitch  or  ^x,y,z,lx,ly,lz
//     (an eye and what it looks at, as his stops are written)  or  %az,el,r
//   &tier=low|mid|high|ultra  &w=&h=  &settle=<frames>  &tex=<texels>&deck=<texels> (the painted maps’ size, over the level’s)
//   &station=projects|home|experience  (a station but Projects has no stops of its own here: its views are @x,y,z,yaw,pitch)
//   &turn=1  the station turned half round and moved, as the dock stands it
//   &tone=aces|film  &bloom=three|r170|off  &ao=on|off  &grade=on|off  &ship=<a GLB’s address>|none
// window.__STATION__ = { ready, calls, triangles, textures, painted, ms, zone, heap }
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FILM_GLSL } from '../../src/lib/three/filmTone.js';
import { loadGLTF } from '../../src/lib/three/gltfCache.js';
import { levelOf } from '../../src/lib/three/built/roomRules.js';
import { createStation } from '../../src/components/universe/places/home/station/stage.js';
import { DECK_C, ROLES, STOPS, rolePos } from '../../src/components/universe/places/home/station/projects/data.js';
import projects from '../../src/components/universe/places/home/station/projects/station.js';

// the stations that can be staged here, each its module (and the models it fetches by name, the level’s cut)
const STATIONS = {
  projects: async () => ({ module: projects, models: {} }),
  home: async (tier) => ({ module: (await import('../../src/components/universe/places/home/station/home/station.js')).default, models: { statue: `/models/universe/home/home/bronze${tier === 'low' ? 'lo' : tier === 'mid' ? '' : 'hq'}.glb` } }),
  experience: async (tier) => {
    const cut = tier === 'low' ? 'lo' : tier === 'mid' ? '' : 'hq';
    const m = (n) => `/models/universe/home/experience/m-${n}${cut}.glb`;
    return { module: (await import('../../src/components/universe/places/home/station/experience/station.js')).default, models: { radar: m('radar'), phones: m('headphones'), turbine: m('engine') } };
  },
};

const q = new URLSearchParams(location.search);
const W = Number(q.get('w') ?? 1120);
const H = Number(q.get('h') ?? 630);
const tier = q.get('tier') ?? 'high';
const level = { ...levelOf(tier), ...(q.get('tex') ? { tex: Number(q.get('tex')) } : {}), ...(q.get('deck') ? { deck: Number(q.get('deck')) } : {}) };
const settle = Number(q.get('settle') ?? 14);
const opt = (k, d) => q.get(k) ?? d;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const Clamp = { uniforms: { tDiffuse: { value: null } }, vertexShader: VERT, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D( tDiffuse, vUv ); gl_FragColor = vec4( min( c.rgb, vec3( 14.0 ) ), c.a ); }' };
const Grade = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5; float r2 = dot( d, d );
      vec2 off = d * r2 * 0.010;
      vec3 c = vec3( texture2D( tDiffuse, vUv + off ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv - off ).b );
      c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.16 );
      c *= mix( 1.0, smoothstep( 0.95, 0.25, sqrt( r2 ) ), 0.42 );
      float n = fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      c += ( n - 0.5 ) * 0.018;
      gl_FragColor = vec4( c, 1.0 );
    }`,
};
// (the map’s film at the room’s exposure, then the sRGB encoding: what the site’s own last pass does)
const Film = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1 } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExposure; varying vec2 vUv;
    ${FILM_GLSL}
    void main() { gl_FragColor = sRGBTransferOETF( vec4( film( texture2D( tDiffuse, vUv ).rgb * uExposure ), 1.0 ) ); }`,
};

// three r170’s bloom blur (its kernels and its sums), for holding a picture against the reference’s own render:
// r186 doubled the kernels and changed their spread
function blur170(kernelRadius) {
  const coefficients = [];
  for (let i = 0; i < kernelRadius; i++) coefficients.push((0.39894 * Math.exp((-0.5 * i * i) / (kernelRadius * kernelRadius))) / kernelRadius);
  return new THREE.ShaderMaterial({
    defines: { KERNEL_RADIUS: kernelRadius },
    uniforms: { colorTexture: { value: null }, invSize: { value: new THREE.Vector2(0.5, 0.5) }, direction: { value: new THREE.Vector2(0.5, 0.5) }, gaussianCoefficients: { value: coefficients } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `#include <common>
      varying vec2 vUv; uniform sampler2D colorTexture; uniform vec2 invSize; uniform vec2 direction; uniform float gaussianCoefficients[KERNEL_RADIUS];
      void main() {
        float weightSum = gaussianCoefficients[0];
        vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * weightSum;
        for ( int i = 1; i < KERNEL_RADIUS; i ++ ) {
          float x = float( i ); float w = gaussianCoefficients[i];
          vec2 uvOffset = direction * invSize * x;
          diffuseSum += ( texture2D( colorTexture, vUv + uvOffset ).rgb + texture2D( colorTexture, vUv - uvOffset ).rgb ) * w;
          weightSum += 2.0 * w;
        }
        gl_FragColor = vec4( diffuseSum / weightSum, 1.0 );
      }`,
  });
}

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const lookAngles = (from, to) => {
  const d = new THREE.Vector3().subVectors(to, from);
  return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))];
};
const SHIP_RY = 2.5;

async function start() {
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(58, W / H, 0.1, 3000);
  camera.rotation.order = 'YXZ';
  camera.fov = 58 * (W < H ? 1.32 : 1);
  camera.updateProjectionMatrix();
  await Promise.race([Promise.all(['700 40px "Chakra Petch"', '600 40px "Chakra Petch"', '500 40px "Chakra Petch"', '500 30px "IBM Plex Mono"', '600 30px "IBM Plex Mono"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});

  const ms = {};
  const t0 = performance.now();
  const shipUrl = opt('ship', '/lab/ref/ship.glb');
  const ship =
    shipUrl === 'none'
      ? null
      : (ctx) =>
          new Promise((res, rej) =>
            new GLTFLoader().load(
              shipUrl,
              (g) => {
                const m = g.scene;
                const box = new THREE.Box3().setFromObject(m);
                const sz = box.getSize(new THREE.Vector3());
                const c = box.getCenter(new THREE.Vector3());
                const holder = new THREE.Group();
                m.position.set(-c.x, -box.min.y, -c.z);
                holder.add(m);
                holder.scale.setScalar(19 / Math.max(sz.x, sz.z));
                holder.position.set(-2, 0.0, -3);
                holder.rotation.y = SHIP_RY;
                m.traverse((o) => {
                  if (!o.isMesh) return;
                  o.castShadow = o.receiveShadow = true;
                  o.material.side = THREE.FrontSide;
                  o.material.envMapIntensity = 1;
                  o.material.userData.envI = 1.15;
                  if (o.material.map) o.material.map.anisotropy = 8;
                });
                ctx.zones.hangar.group.add(holder);
                ctx.noProbe.push(holder);
                ctx.ship = holder;
                const dir = new THREE.Vector3(Math.sin(SHIP_RY), 0, Math.cos(SHIP_RY));
                for (const k of [-7, -3.5, 0, 3.5, 7]) ctx.blocks.push([-2 + dir.x * k, 0, -3 + dir.z * k, 4.2]);
                res();
              },
              undefined,
              rej,
            ),
          );
  // (&turn=1: the station staged turned half round and moved, as the dock stands it; the picture is the same)
  const root = new THREE.Group();
  if (opt('turn', '0') === '1') {
    root.rotation.y = Math.PI;
    root.position.set(0, 0, 30);
  }
  scene.add(root);
  root.updateMatrixWorld(true);
  const id = opt('station', 'projects');
  if (!STATIONS[id]) throw new Error(`no station called ${id} here`);
  const { module, models } = await STATIONS[id](tier);
  const stage = await createStation({ renderer, scene, root, camera, level, module, models, load: (url) => loadGLTF(url), ship: id === 'projects' ? ship : null, act: { role() {}, stop() {}, fly() {}, card() {}, stations() {}, toast() {} }, now: () => performance.now(), step: () => new Promise((r) => setTimeout(r, 0)) });
  ms.build = Math.round(performance.now() - t0);
  ms.paint = stage.maps.painted().reduce((s, p) => s + p.ms, 0);
  stage.resize(W, H);

  // ── the post chain: the reference’s, each part switchable ──
  const target = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: level.msaa });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(Clamp));
  if (opt('ao', 'on') === 'on') {
    const full = level.occlusion.scale >= 1;
    const gtao = new GTAOPass(scene, camera, full ? W : Math.ceil(W * level.occlusion.scale), full ? H : Math.ceil(H * level.occlusion.scale));
    gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.3, thickness: 1.4, scale: 1.2, samples: level.occlusion.samples, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: level.occlusion.samples });
    gtao.blendIntensity = 0.95;
    // (what is not there to shade or be shaded: the sky, glass, the door’s field, dust, holograms)
    const hide = gtao._overrideVisibility;
    gtao._overrideVisibility = function () {
      hide.call(this);
      for (const o of stage.ctx.noAO)
        if (o.visible) {
          o.visible = false;
          this._visibilityCache.push(o);
        }
    };
    if (!full) {
      const size = gtao.setSize.bind(gtao);
      gtao.setSize = (w, h) => size(Math.ceil(w * level.occlusion.scale), Math.ceil(h * level.occlusion.scale));
    }
    composer.addPass(gtao);
  }
  const bloomKind = opt('bloom', 'r170');
  if (bloomKind !== 'off') {
    // (the reference’s 0.22 was three r170’s, whose last blend multiplied the glow by its own alpha, the strength
    // times the mips’ shares (3 at this radius): 0.22 × 0.66 of the blurred light. r186 blends it as it is and
    // multiplies by 3, so the same picture is the strength squared)
    const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), Number(opt('bs', 0.22 * 0.22)), 0.6, 1.25);
    if (bloomKind === 'r170') {
      const texel = bloom.separableBlurMaterials.map((m) => m.uniforms.invSize.value.clone());
      bloom.separableBlurMaterials.forEach((m) => m.dispose());
      bloom.separableBlurMaterials = [3, 5, 7, 9, 11].map((k, i) => {
        const m = blur170(k);
        m.uniforms.invSize.value.copy(texel[i]);
        return m;
      });
    }
    composer.addPass(bloom);
  }
  const film = opt('tone', 'aces') === 'film' ? new ShaderPass(Film) : null;
  composer.addPass(film ?? new OutputPass());
  const grade = opt('grade', 'on') === 'on' ? new ShaderPass(Grade) : null;
  if (grade) composer.addPass(grade);

  // ── the camera, put where a stop or the address says ──
  const view = opt('view', 'hangar');
  let outside = false;
  if (view[0] === '^') {
    const [x, y, z, lx, ly, lz] = view.slice(1).split(',').map(Number);
    camera.position.set(x, y, z);
    const [yaw, pitch] = lookAngles(camera.position, new THREE.Vector3(lx, ly, lz));
    camera.rotation.set(pitch, yaw, 0);
    // (an eye in no room is out in space: the hull’s own light and cube)
    outside = !stage.zoneAt(camera.position);
  } else if (view[0] === '@') {
    const [x, y, z, yaw, pitch] = view.slice(1).split(',').map(Number);
    camera.position.set(x, y, z);
    camera.rotation.set(pitch, yaw, 0);
  } else if (view[0] === '%' || view === 'ext') {
    const [az, el, r] = view[0] === '%' ? view.slice(1).split(',').map(Number) : [-0.62, 0.26, W / H < 1 ? 200 : 125];
    const tgt = new THREE.Vector3(34, 5, 0);
    camera.position.set(tgt.x + r * Math.cos(el) * Math.sin(az), tgt.y + r * Math.sin(el), tgt.z - r * Math.cos(el) * Math.cos(az));
    const [yaw, pitch] = lookAngles(camera.position, tgt);
    camera.rotation.set(pitch, yaw, 0);
    outside = true;
  } else {
    const role = ROLES.find((r) => r.id === view);
    let p;
    let look;
    if (role) {
      const [x, z] = rolePos(role);
      const dx = DECK_C[0] - x;
      const dz = DECK_C[1] - z;
      const l = Math.hypot(dx, dz);
      p = [x + (dx / l) * 3.5, 1.75, z + (dz / l) * 3.5];
      look = [x - (dx / l) * 0.3, 1.95, z - (dz / l) * 0.3];
    } else {
      const stop = STOPS.find((s) => s.id === view) ?? STOPS[0];
      p = stop.p;
      look = stop.look;
    }
    camera.position.fromArray(p);
    const [yaw, pitch] = lookAngles(camera.position, v3(look));
    camera.rotation.set(pitch, yaw, 0);
  }
  // (the camera’s place is the station’s own: turned and moved with it)
  camera.updateMatrix();
  camera.matrix.premultiply(root.matrixWorld);
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
  camera.updateMatrixWorld();

  // ── frames: the markers as the reference’s focus leaves them with nothing in focus, then the picture ──
  let time = 0;
  let zone = null;
  renderer.info.autoReset = false;
  const frame = (dt) => {
    time += dt;
    renderer.info.reset();
    const now = stage.frame(dt, time, camera, { outside });
    zone = now.zone;
    renderer.toneMappingExposure = now.exposure;
    if (film) film.uniforms.uExposure.value = now.exposure;
    const here = (stage.zoneAt(stage.local(camera.position)) ?? stage.zones[module.hub]).name;
    for (const h of stage.ctx.hots) {
      const hot = h.userData.hot;
      const m = hot.marker;
      if (!m) continue;
      m.visible = !outside && zone !== stage.zones.ext && hot.zone === here;
      if (!m.visible) continue;
      m.material.opacity = 0.34 + 0.14 * Math.sin(time * 3 + m.position.x);
      m.scale.setScalar(0.19);
      m.material.color.setHex(0x9fdcff);
    }
    if (grade) grade.uniforms.uTime.value = time;
    composer.render(dt);
  };
  const t1 = performance.now();
  for (let i = 0; i < settle; i++) frame(0.1);
  ms.frame = Math.round((performance.now() - t1) / settle);
  const { calls, triangles } = renderer.info.render;
  window.__frame = frame;
  return { calls, triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, painted: stage.maps.painted(), ms, zone: zone?.name, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
}

start()
  .then((info) => {
    window.__STATION__ = { ready: true, ...info };
  })
  .catch((e) => {
    window.__STATION__ = { ready: true, failed: String(e?.stack ?? e) };
    throw e;
  });
