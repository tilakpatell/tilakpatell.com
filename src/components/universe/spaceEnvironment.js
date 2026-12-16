// What shiny things on the map reflect (post.js's spaceEnvironment, its
// words there), apart from the passes: the jump's overlay makes its own for
// the ship it takes through a great portal (hyperspace3d/rideLook.js, by
// universe/shared/ride.js), on its own renderer, without the composer and
// its passes coming with it.

import * as THREE from 'three';
import { precompile } from '../../lib/three/renderer';

export const LIGHT = new THREE.Vector3(-0.6, 0.62, 0.48).normalize(); // the key light, upper left
export const FILL = new THREE.Vector3(0.7, -0.4, -0.3).normalize();

export function spaceEnvironment(renderer, sky, opts) {
  const maker = createSpaceEnvironment(renderer, sky);
  const rt = maker.make(opts);
  maker.dispose();
  return rt;
}

// The same, made again and again (the universe map, each time the star that
// lights you changes): one generator and one little scene kept between, the
// star moved and tinted, so a remake draws with shaders already made. Made
// afresh each time, the generator's blur and the spheres' shaders were
// compiled again in the frame it happened (five programs: the frame through
// Rick's portal, which crosses to the Curve's sun, was the slowest of a flight).
//
// Its first make() compiled everything it draws with (the little scene's
// spheres, three's background box, the generator's blur and its GGX pass)
// and drew with them at once: the first draw waits on each link, the page
// held for it (in software GL most of a 1.8 s task as the map was made,
// just after the front door's welcome shows). prime() compiles them first,
// a slice at a time, `frame` between (the map's prepFrame), and is kept once
// they're linked, so the make() after it draws with shaders already made.
// It reaches three's PMREMGenerator by its own names (_setSize,
// _allocateTargets, _blurMaterial…): a three that renames them is primed for
// nothing, and the make() after works as it did.
//
// And the sky in it can be the one the ship is in (./skyReflect.js's cube,
// drawn round the ship as it flies): setSky(cube, gain) puts that cube on the
// sphere in place of the picture, at `gain` times its light; setSky(null)
// puts the picture back. Both spheres' shaders are primed, so the swap
// compiles nothing.
//
// createSpaceEnvironment(renderer, sky) → { prime({ frame }) → Promise,
//   make({ light, colour, second }) → a PMREM render target (yours to dispose);
//     second: { light, colour, strength } a second sun's star, where a system has two (its strength the key's share)
//   setSky(cube | null, gain), again() → make() with the last options, dispose() }
//   size: the environment's cube size (fromScene's own 256 unless given: Ultra's map makes it at its probe's 512,
//   ./skyReflect.js's `pmrem`, so the cube's sharper texels are not blurred back to 256)
//   joined: true for a scene in the one picture (lib/three/picture.js: the universe map): no painted star
//   and no fill in what it makes, the sky alone. The key carries the sun, so a star in the environment
//   is its light twice, and a rough face turned from the sun took it again through the blur; and the
//   picture has no fill. The worlds that have not joined keep both until they do.
// (a star's colour as a tint, half way: its brightest channel kept at the white's; `k` its strength, the key's 1)
function tint(mesh, colour, k) {
  mesh.material.color.setRGB(9 * k, 8.2 * k, 7.2 * k);
  if (colour) mesh.material.color.multiply(new THREE.Color(...colour.map((c) => 0.5 + (0.5 * c) / Math.max(...colour, 1e-3))));
}

// (`star`: the key's star painted in even when joined: the light from scratch, lightMode.js, where a plate catches it)
export function createSpaceEnvironment(renderer, sky, { joined = false, size = 256, star: starOn = false } = {}) {
  const env = new THREE.Scene();
  const made = [];
  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    env.add(m);
    made.push(geo, mat);
    return m;
  };
  const picture = add(
    new THREE.SphereGeometry(10, 48, 24),
    sky ? new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, color: joined ? new THREE.Color(1, 1, 1) : new THREE.Color(3, 3, 3.4) }) : new THREE.MeshBasicMaterial({ color: '#0b0f1c', side: THREE.BackSide }),
  );
  // (the live sky: its cube read the way out through each point of the sphere, as it was drawn)
  const live = add(
    picture.geometry,
    new THREE.ShaderMaterial({
      name: 'space.liveSky',
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSky: { value: null }, uGain: { value: 1 } },
      vertexShader: 'varying vec3 vDir;\nvoid main() {\n  vDir = position;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}',
      fragmentShader: 'uniform samplerCube uSky;\nuniform float uGain;\nvarying vec3 vDir;\nvoid main() {\n  gl_FragColor = vec4(textureCube(uSky, normalize(vDir)).rgb * uGain, 1.0);\n}',
    }),
  );
  live.visible = false;
  let last = {};
  const star = add(new THREE.SphereGeometry(1.5, 24, 12), new THREE.MeshBasicMaterial());
  // (a second sun, where the light it's made for has one: the galaxy's twin-sunned systems, hyperspace3d/rideLook.js;
  // the same material's program as the first's, so it primes and compiles nothing new, and hidden with none)
  const twin = add(star.geometry, new THREE.MeshBasicMaterial());
  twin.visible = false;
  const fill = add(new THREE.SphereGeometry(2.2, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.45, 1.1) }));
  fill.position.copy(FILL).multiplyScalar(7);
  fill.visible = !joined;
  const pmrem = new THREE.PMREMGenerator(renderer);
  return {
    async prime({ frame } = {}) {
      const SIZE = size; // (the size make() draws at, so what's primed is what it draws with)
      if (typeof pmrem._setSize !== 'function' || typeof pmrem._allocateTargets !== 'function') return;
      let into = null;
      const stage = new THREE.Scene();
      const quad = [];
      try {
        pmrem._setSize(SIZE);
        // (its ping-pong target and the blur and GGX materials, made now as
        // make() would make them, kept for it: a second call at this size
        // makes nothing new)
        into = pmrem._allocateTargets();
        // the little scene and the background box, drawn into the cube's faces
        const eye = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
        const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: 'PMREM.Background', side: THREE.BackSide, depthWrite: false, depthTest: false }));
        quad.push(box.geometry, box.material);
        const faces = new THREE.Scene();
        faces.add(box, ...env.children.map((m) => new THREE.Mesh(m.geometry, m.material)));
        await precompile(renderer, faces, eye, faces, into, frame ? { frame } : {});
        // the blur and the GGX pass, drawn on its planes into its ping-pong target
        const plane = pmrem._lodMeshes?.[0]?.geometry;
        for (const m of [pmrem._blurMaterial, pmrem._ggxMaterial]) if (plane && m) stage.add(new THREE.Mesh(plane, m));
        if (stage.children.length) await precompile(renderer, stage, eye, stage, pmrem._pingPongRenderTarget ?? into, frame ? { frame } : {});
      } catch {
        // (primed for nothing: make() compiles them itself, as before)
      } finally {
        into?.dispose();
        for (const thing of quad) thing.dispose();
      }
    },
    make({ light = LIGHT, colour = null, second = null } = {}) {
      last = { light, colour, second };
      tint(star, colour, 1);
      star.position.copy(light).normalize().multiplyScalar(7);
      star.visible = !joined || starOn;
      twin.visible = (!joined || starOn) && Boolean(second?.light);
      if (twin.visible) {
        tint(twin, second.colour ?? null, Math.max(0, Math.min(1, second.strength ?? 1)));
        twin.position.copy(second.light).normalize().multiplyScalar(7);
      }
      return pmrem.fromScene(env, 0.02, 0.1, 100, { size });
    },
    setSky(cube, gain = 1) {
      live.material.uniforms.uSky.value = cube ?? null;
      live.material.uniforms.uGain.value = gain;
      live.visible = Boolean(cube);
      picture.visible = !cube;
    },
    again() {
      return this.make(last);
    },
    dispose() {
      pmrem.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}
