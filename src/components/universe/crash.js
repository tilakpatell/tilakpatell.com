// What a crash looks like, and coming back from one.
//
// hit() plays the impact where the ship went in: a flash hot enough to
// bloom, a billowing fireball cooling through orange to dark red, sparks and
// plates of hull thrown out tumbling, the dust (or a giant's cloud) thrown up
// off the surface in its colour, and on a planet a shockwave that runs out
// over its surface and a crater that glows white, cools to red and goes dark
// (into a giant's clouds, the wave alone, in its colour: there's no ground to
// scar); the sun just swallows the ship in a flare. All of it goes on round
// with the body it hit (a generated one goes round its star as it plays),
// and the shockwave's shell is sized in the body's own space (its mesh is
// already the planet's size: scaled by the radius again, it stood far off
// the surface and never showed).
// arrive() brings the ship back: out of a green portal for Rick's cruiser,
// out of hyperspace (a flash and a ring of light) for the others.
// Everything is made once and reused, so a crash costs a few draws while it
// plays and nothing after.
//
// createCrash(parent, { tier, flakes }) → { hit(info), arrive(info), spray(info), carry(d), update(dt, camera) → busy, prime(), dispose() }
//   flakes: it throws up what the place it hit is made of (crashFlavour.js: hit's `flavour`), its
//   Meshy models fetched on prime() (the scene's own crash has them; its pops none), each readied
//   by warm(mesh) as it comes
//   spray({ point, normal, scale, flavour, share, colour, velocity }): a ring's grains knocked off
//   the hull (ringScene.js), its flakes taking the hull's velocity, and a breath of dust
// Points are in `parent`'s space (the map's, where the ship flies).

import * as THREE from 'three';
import { RICK_PORTAL_GLSL, RICK_PORTAL_OUTPUT } from '../../lib/three/rickPortal';
import { sharpen } from '../../lib/three/textures';
import { createFlakes, createPlates, createPuffs, flakeMeshes, plateGeometry, puffTexture, softRing } from './crashBits';
import { flakeAtlas } from './flakeAtlas';
import { PROPS, upgrade } from './meshyProps';

const SPARKS = 90;
const SHARDS = 18;
const FIRE = 16;
const DUST = 22;
// a crash's own debris (crashFlavour.js's MOTION is a plate's size): thrown out past the fireball, the
// biggest a fifth of it, so what the place is made of reads from where the camera watches
const FLAKE_SCALE = 2.5;

// a soft round spot, white in the middle: the flash, the sparks
function spot() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  sharpen(t);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// On the planet's surface: the shockwave, a ring running out from where the
// ship went in, and the crater, glowing and cooling (uCrater 0: a giant's
// cloud tops, the ring alone)
const SHELL_FRAG = `
uniform vec3 uDir;
uniform float uAge;
uniform vec3 uWave;
uniform float uCrater;
varying vec3 vP;
void main() {
  float ang = acos(clamp(dot(normalize(vP), uDir), -1.0, 1.0)); // 0 where it went in
  float front = 0.15 + uAge * 1.5;
  // (squares multiplied out: pow() of anything below zero is NaN on some GPUs)
  // (a thin bright front with a fainter wake behind it, as dust thrown along the ground)
  float r = (ang - front) / (0.022 + uAge * 0.022);
  float wake = (ang - front) / (0.08 + uAge * 0.06);
  float ring = (exp(-r * r) + 0.35 * exp(-wake * wake) * step(ang, front)) * exp(-uAge * 1.3);
  float crater = exp(-ang * ang / 0.0025);
  float halo = exp(-ang * ang / 0.018) * 0.22;
  float heat = exp(-uAge * 0.55);
  vec3 hot = mix(vec3(0.45, 0.05, 0.01), vec3(3.2, 1.4, 0.4), heat);
  vec3 col = uWave * ring * 0.7 + uCrater * hot * (crater + halo * heat) * smoothstep(9.0, 4.0, uAge);
  gl_FragColor = vec4(col, 1.0);
}`;

const PORTAL_FRAG = `
uniform float uT;
uniform float uOpen;
varying vec2 vUv;
${RICK_PORTAL_GLSL}
void main() {
  vec4 c = portalLinear((vUv * 2.0 - 1.0) * 1.22, uT, uOpen, 7.0);
  if (c.a < 0.004) discard;
  gl_FragColor = c;
  ${RICK_PORTAL_OUTPUT}
}`;

const UV_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// the flakes' materials on this renderer: lit and cut out of the sheet, light added over the bloom, a model's
const FLAKE_MATS = {
  flat: (map) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.15 }),
  light: (map) => new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }),
  chunk: () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.35 }),
};

export function createCrash(parent, { tier = 'mid', flakes: withFlakes = false, warm = null } = {}) {
  const tex = spot();
  const made = [tex];
  const keep = (...things) => {
    made.push(...things);
    return things[0];
  };

  // the flash
  const flashMat = keep(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(6, 3.6, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const flash = new THREE.Sprite(flashMat);
  flash.visible = false;
  parent.add(flash);

  // the shockwave and crater, laid over a planet's surface
  const shellMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: SHELL_FRAG,
      uniforms: { uDir: { value: new THREE.Vector3(0, 0, 1) }, uAge: { value: 0 }, uWave: { value: new THREE.Color(1.6, 1.2, 0.9) }, uCrater: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shell = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 96, 48)), shellMat);
  shell.visible = false;

  // sparks, thrown out from the impact and slowing
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkCol = new Float32Array(SPARKS * 3);
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkMat = keep(new THREE.PointsMaterial({ map: tex, size: 0.09, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  sparks.visible = false;
  parent.add(sparks);
  const sparkV = Array.from({ length: SPARKS }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, heat: 1 }));

  // plates of hull, tumbling out, glowing where they tore and cooling
  const shardMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.75, roughness: 0.38, emissive: '#ff7a2a', emissiveIntensity: 3, side: THREE.DoubleSide }));
  const shards = new THREE.InstancedMesh(keep(plateGeometry()), shardMat, SHARDS);
  // (from mid up, the torn hull Meshy made, its maps on this material, which still cools as it flies: meshyProps.js)
  upgrade(shards, 'plate', { tier, adopt: true });
  shards.frustumCulled = false;
  shards.visible = false;
  parent.add(shards);
  const plates = createPlates(shards);

  // the fireball, and the dust (or cloud) thrown up after it: billows facing the camera
  const puffTex = keep(puffTexture());
  const quad = keep(new THREE.PlaneGeometry(1, 1));
  const billows = (n, name) => {
    const mesh = new THREE.InstancedMesh(quad, keep(new THREE.MeshBasicMaterial({ map: puffTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };
  const fireMesh = billows(FIRE, 'crash-fire');
  const dustMesh = billows(DUST, 'crash-dust');
  const fire = createPuffs(fireMesh, { kind: 'fire' });
  const dust = createPuffs(dustMesh, { kind: 'dust' });

  // what the place throws up that is its own: paper, notes, coins, embers (crashFlavour.js)
  const flakeSet = withFlakes ? flakeMeshes(parent, { make: FLAKE_MATS, tier, upgrade, props: PROPS, map: flakeAtlas(), warm }) : null;
  const flakes = flakeSet ? createFlakes({ ...flakeSet }) : null;

  // coming back: the cruiser's portal, the others' ring of light
  const portalMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: UV_VERT,
      fragmentShader: PORTAL_FRAG,
      uniforms: { uT: { value: 0 }, uOpen: { value: 0 } },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const portal = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), portalMat);
  portal.name = 'crash-portal';
  portal.visible = false;
  parent.add(portal);
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 3, 5), vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }));
  const ring = new THREE.Mesh(keep(softRing()), ringMat);
  ring.visible = false;
  parent.add(ring);

  const fx = { hit: -1, arrive: -1, flashAt: -1, kind: null, flashSize: 1, flashColor: new THREE.Color(), body: null, spot: new THREE.Vector3(), spotAt: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  const moved = new THREE.Vector3();
  const faceQ = new THREE.Quaternion();
  // where the spot it hit is now, in the parent's space (held on the body, which goes round and turns)
  const spotNow = (v) => parent.worldToLocal(fx.body.localToWorld(v.copy(fx.spot)));
  const q = new THREE.Quaternion();
  const dustTint = new THREE.Color();
  const rand = (a, b) => a + Math.random() * (b - a);
  const randomDir = (v) => v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
  let clock = 0;

  // face the camera: undo the parent's turn, then take the camera's
  const face = (obj, camera) => {
    parent.getWorldQuaternion(q);
    obj.quaternion.copy(q.invert()).multiply(camera.quaternion);
  };

  return {
    // info: { point, normal (unit, out of the surface), body (the planet's
    // surface mesh, for the shockwave; none for a station), radius, sun,
    // colour (a giant's), gas (a giant's clouds: the wave in its colour, no crater), flavour
    // (what it throws up that is its own: crashFlavour.js) }
    hit({ point, normal, body = null, radius = 1, sun = false, colour = null, gas = false, flavour = null }) {
      fx.hit = clock;
      fx.flashAt = clock;
      fx.flashSize = sun ? 2.4 : 0.55 + Math.min(radius, 12) * 0.25;
      fx.flashColor.setRGB(...(sun ? [6, 2.8, 0.9] : [4, 2.4, 1.1]));
      if (colour) fx.flashColor.set(colour).multiplyScalar(4.5); // (a giant's clouds: its own colour)
      flash.position.copy(point).addScaledVector(normal, 0.12);
      flash.visible = true;
      // (how big the fire and the dust are: by the planet, within reason; the sun's its own)
      const scale = sun ? 1.6 : 0.3 + Math.min(radius, 12) * 0.08;
      fire.emit({ point, normal, scale: sun ? scale * 1.4 : scale, heat: sun ? 1.4 : 1 });
      if (!sun) dust.emit({ point, normal, scale: gas ? scale * 1.5 : scale, colour: colour ? dustTint.set(colour) : null });
      else dust.clear();
      if (flakes && !sun && flavour) flakes.emit({ point, normal, scale: scale * FLAKE_SCALE, flavour });
      fx.body = body && !sun ? body : null;
      if (fx.body) {
        fx.body.worldToLocal(parent.localToWorld(fx.spot.copy(point)));
        fx.spotAt.copy(point);
      }
      // sparks: mostly outward, fanned
      for (let i = 0; i < SPARKS; i++) {
        const sp = sparkV[i];
        randomDir(sp.v).addScaledVector(normal, 1.3).normalize().multiplyScalar(rand(1.2, sun ? 5 : 3.6));
        sp.life = 0;
        sp.max = rand(0.5, 1.4);
        sp.heat = rand(0.6, 1.4);
        sparkPos[i * 3] = point.x;
        sparkPos[i * 3 + 1] = point.y;
        sparkPos[i * 3 + 2] = point.z;
      }
      sparks.visible = true;
      // the hull: not from the sun, which takes it all
      if (sun) plates.clear();
      else plates.emit({ point, normal, scale: 0.6 + Math.min(radius, 12) * 0.04 });
      // the shockwave over the surface (planets only: stations and the sun have none)
      shell.removeFromParent();
      shell.visible = false;
      if (body && !sun) {
        body.add(shell);
        parent.localToWorld(tmp.copy(point));
        body.worldToLocal(tmp);
        // (the surface's own radius in its own space: how far the point is from its middle there)
        shell.scale.setScalar(tmp.length() * 1.006);
        shellMat.uniforms.uDir.value.copy(tmp).normalize();
        shellMat.uniforms.uAge.value = 0;
        shellMat.uniforms.uCrater.value = gas ? 0 : 1;
        if (gas && colour) shellMat.uniforms.uWave.value.set(colour).multiplyScalar(1.8);
        else shellMat.uniforms.uWave.value.setRGB(1.6, 1.2, 0.9);
        shell.visible = true;
      }
    },

    // info: { point, kind (the ship), heading }
    arrive({ point, kind, heading = 0, size = 1 }) {
      fx.arrive = clock;
      fx.kind = kind;
      fx.size = Number.isFinite(size) && size > 0 ? size : 1; // (a jump out of a better hyperdrive comes out of a wider ring: ships/looks.js's jumpSize)
      if (kind === 'cruiser') {
        portal.position.copy(point);
        portal.visible = true;
      } else {
        ring.position.copy(point);
        ring.rotation.set(0, heading, 0);
        ring.visible = true;
        flash.position.copy(point);
        fx.flashAt = clock;
        fx.flashColor.setRGB(1.6, 2.3, 4);
        fx.flashSize = 0.32 * fx.size;
        flash.visible = true;
      }
    },

    update(dt, camera) {
      clock += dt;
      let busy = false;

      // carried on with the spot it hit, as the body goes round and turns
      if (fx.body) {
        spotNow(tmp);
        moved.subVectors(tmp, fx.spotAt);
        fx.spotAt.copy(tmp);
        if (moved.lengthSq() > 0) {
          flash.position.add(moved);
          for (let i = 0; i < SPARKS; i++) {
            sparkPos[i * 3] += moved.x;
            sparkPos[i * 3 + 1] += moved.y;
            sparkPos[i * 3 + 2] += moved.z;
          }
          plates.shift(moved);
          fire.shift(moved);
          dust.shift(moved);
          flakes?.shift(moved);
        }
      }
      // (the billows face the camera: the parent's turn undone, then the camera's)
      if (camera) faceQ.copy(parent.getWorldQuaternion(q).invert().multiply(camera.quaternion));
      if (fireMesh.visible) busy = fire.step(dt, faceQ) || busy;
      if (dustMesh.visible) busy = dust.step(dt, faceQ) || busy;
      if (flakes) busy = flakes.step(dt, faceQ) || busy;

      // the flash: up fast, then gone
      if (flash.visible) {
        const a = clock - fx.flashAt;
        const k = a < 0.08 ? a / 0.08 : Math.exp(-(a - 0.08) * 5);
        flash.scale.setScalar(fx.flashSize * (0.4 + Math.min(1, a / 0.12) * 0.8));
        flashMat.color.copy(fx.flashColor).multiplyScalar(k);
        if (a > 1.2) flash.visible = false;
        busy = true;
      }

      if (sparks.visible) {
        let any = false;
        for (let i = 0; i < SPARKS; i++) {
          const sp = sparkV[i];
          sp.life += dt;
          const k = Math.max(0, 1 - sp.life / sp.max);
          if (k > 0) any = true;
          sp.v.multiplyScalar(Math.exp(-dt * 2.2));
          sparkPos[i * 3] += sp.v.x * dt;
          sparkPos[i * 3 + 1] += sp.v.y * dt;
          sparkPos[i * 3 + 2] += sp.v.z * dt;
          const h = k * k * sp.heat;
          sparkCol[i * 3] = 5 * h;
          sparkCol[i * 3 + 1] = 2.4 * h * k;
          sparkCol[i * 3 + 2] = 0.7 * h * k * k;
        }
        sparkGeo.attributes.position.needsUpdate = true;
        sparkGeo.attributes.color.needsUpdate = true;
        sparks.visible = any;
        busy ||= any;
      }

      if (shards.visible) {
        busy = plates.step(dt) || busy;
        shardMat.emissiveIntensity = 3 * Math.exp(-(clock - fx.hit) * 1.4);
      }

      if (shell.visible) {
        const a = clock - fx.hit;
        shellMat.uniforms.uAge.value = a;
        if (a > 9) {
          shell.visible = false;
          shell.removeFromParent();
          fx.body = null;
        }
        busy = true;
      }

      if (portal.visible) {
        // swirls open, holds while the ship comes out, closes
        const a = clock - fx.arrive;
        const open = a < 0.45 ? a / 0.45 : a < 1.1 ? 1 : Math.max(0, 1 - (a - 1.1) / 0.4);
        portalMat.uniforms.uOpen.value = open;
        portalMat.uniforms.uT.value = clock;
        portal.scale.setScalar(0.5 * (0.3 + 0.7 * open) * (fx.size ?? 1));
        if (camera) face(portal, camera);
        if (a > 1.5) portal.visible = false;
        busy = true;
      }

      if (ring.visible) {
        const a = clock - fx.arrive;
        const k = Math.min(1, a / 0.7);
        // (out fast and easing, so it opens as a wave and not at a steady crawl)
        ring.scale.setScalar((0.04 + (1 - (1 - k) ** 3) * 0.3) * (fx.size ?? 1));
        ringMat.color.setRGB(2.2, 3, 5).multiplyScalar((1 - k) ** 2);
        if (a > 0.7) ring.visible = false;
        busy = true;
      }
      return busy;
    },

    // (the flakes' models fetched: once the map's come, so they don't hold it up)
    prime() {
      flakeSet?.prime();
    },

    // a ring flown through (ringScene.js): its ice, grit or notes knocked off the hull (flavour,
    // share: how much of it), and a breath of its dust in `colour`
    spray({ point, normal, scale = 0.3, flavour = null, share = 1, colour = null, velocity = null }) {
      if (flakes && flavour) flakes.emit({ point, normal, scale, flavour, share, velocity });
      if (colour) dust.emit({ point, normal, scale: scale * 0.5, colour: dustTint.set(colour) });
    },
    // and carried on with the ring as it goes round (d: how far it went this frame)
    carry(d) {
      flakes?.shift(d);
      dust.shift(d);
    },

    dispose() {
      flakeSet?.dispose();
      shell.removeFromParent();
      for (const o of [flash, sparks, shards, fireMesh, dustMesh, portal, ring]) o.removeFromParent();
      shards.userData.propGone = true;
      if (shards.userData.prop) shards.geometry.dispose();
      shards.dispose();
      fireMesh.dispose();
      dustMesh.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}
