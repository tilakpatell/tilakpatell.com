// crash.js on the node renderer: what a crash looks like, and coming back
// from one.
//
// hit() plays the impact where the ship went in: a flash hot enough to
// bloom, a billowing fireball cooling through orange to dark red, sparks and
// plates of hull thrown out tumbling, the dust (or a giant's cloud) thrown up
// off the surface in its colour, and on a planet a shockwave that runs out
// over its surface and a crater that glows white, cools to red and goes dark
// (into a giant's clouds, the wave alone, in its colour: there's no ground to
// scar); the sun just swallows the ship in a flare. All of it goes on round
// with the body it hit, and the shockwave's shell is sized in the body's own
// space (crashBits.js holds what the two share).
// arrive() brings the ship back: out of a green portal for Rick's cruiser,
// out of hyperspace (a flash and a ring of light) for the others.
// Everything is made once and reused, so a crash costs a few draws while it
// plays and nothing after.
//
// createCrash(parent, { tier, flakes }) → { hit(info), arrive(info), spray(info), carry(d), update(dt, camera) → busy, prime(), dispose() }
//   (flakes: crash.js's, with their materials' node twins)
// Points are in `parent`'s space (the map's, where the ship flies).
//
// What differs on the node renderer: each material is its node twin with
// the same settings; the shockwave’s and the portal’s shaders are nodes,
// line for line (the portal’s swirl is portalFxNodes.js’s, swirl.js’s
// portal() as nodes), their uniforms the same names on `material.uniforms`.
// The sparks were points sized by PointsMaterial’s `size`, and the node
// renderer draws a point one pixel wide, so a spark is a sprite instanced
// once a point (three’s PointsNodeMaterial on a Sprite with a count, its
// place and colour instance attributes), the same size in the same pixels.
// The portal was written premultiplied; the node material multiplies by
// the alpha itself where premultipliedAlpha is set, so the colour is
// divided out first (nothing under 0.004 is drawn at all, as before).

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, PointsNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { acos, clamp, dot, exp, float, instancedBufferAttribute, max, mix, normalize, positionGeometry, smoothstep, step, texture, uniform, uv, vec3, vec4 } from 'three/tsl';
import { swirl } from '../../lib/three/portalFxNodes';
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

// On the planet’s surface: the shockwave, a ring running out from where the
// ship went in, and the crater, glowing and cooling (SHELL_FRAG, as nodes;
// uCrater 0: a giant's cloud tops, the ring alone)
function shellMaterial(u) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, forceSinglePass: true });
  const vP = positionGeometry.toVarying('vP');
  const ang = acos(clamp(dot(normalize(vP), u.uDir), -1, 1)); // 0 where it went in
  const front = u.uAge.mul(1.5).add(0.15);
  // (squares multiplied out: pow() of anything below zero is NaN on some GPUs)
  // (a thin bright front with a fainter wake behind it, as dust thrown along the ground)
  const r = ang.sub(front).div(u.uAge.mul(0.022).add(0.022));
  const wake = ang.sub(front).div(u.uAge.mul(0.06).add(0.08));
  const ring = exp(r.mul(r).negate())
    .add(exp(wake.mul(wake).negate()).mul(0.35).mul(step(ang, front)))
    .mul(exp(u.uAge.mul(-1.3)));
  const crater = exp(ang.mul(ang).negate().div(0.0025));
  const halo = exp(ang.mul(ang).negate().div(0.018)).mul(0.22);
  const heat = exp(u.uAge.mul(-0.55));
  const hot = mix(vec3(0.45, 0.05, 0.01), vec3(3.2, 1.4, 0.4), heat);
  // (smoothstep(9, 4, age), its edges reversed: WGSL’s is undefined there)
  const fade = smoothstep(4, 9, u.uAge).oneMinus();
  material.colorNode = u.uWave
    .mul(ring)
    .mul(0.7)
    .add(
      hot
        .mul(crater.add(halo.mul(heat)))
        .mul(fade)
        .mul(u.uCrater),
    );
  material.uniforms = u;
  return material;
}

// PORTAL_FRAG, as nodes: the show’s swirl on the plane
function portalMaterial(u) {
  const material = new MeshBasicNodeMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, fog: false, forceSinglePass: true });
  const c = swirl(uv().mul(2).sub(1).mul(1.22), u.uT, u.uOpen, float(7));
  material.colorNode = c.rgb.mul(1.6).div(max(c.a, 0.004));
  material.opacityNode = c.a;
  material.maskNode = c.a.greaterThanEqual(0.004);
  material.uniforms = u;
  return material;
}

// the sparks: a PointsMaterial with the spot for its map, its colours each
// spark’s, the spark a sprite with its place and colour stepped once an instance
function sparkMaterial(map, position, color) {
  const material = new PointsNodeMaterial({ map, size: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  material.positionNode = position;
  material.colorNode = vec4(color.toVarying('vColor'), 1).mul(texture(map, uv()));
  return material;
}

// the flakes' materials, crash.js's FLAKE_MATS' twins
const FLAKE_MATS = {
  flat: (map) => new MeshStandardNodeMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.15 }),
  light: (map) => new MeshBasicNodeMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }),
  chunk: () => new MeshStandardNodeMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.35 }),
};

export function createCrash(parent, { tier = 'mid', flakes: withFlakes = false, warm = null } = {}) {
  const tex = spot();
  const made = [tex];
  const keep = (...things) => {
    made.push(...things);
    return things[0];
  };

  // the flash
  const flashMat = keep(new SpriteNodeMaterial({ map: tex, color: new THREE.Color(6, 3.6, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const flash = new THREE.Sprite(flashMat);
  flash.visible = false;
  parent.add(flash);

  // the shockwave and crater, laid over a planet's surface
  const shellMat = keep(shellMaterial({ uDir: uniform(new THREE.Vector3(0, 0, 1)), uAge: uniform(0), uWave: uniform(new THREE.Color(1.6, 1.2, 0.9)), uCrater: uniform(1) }));
  const shell = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 96, 48)), shellMat);
  shell.visible = false;

  // sparks, thrown out from the impact and slowing
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkCol = new Float32Array(SPARKS * 3);
  // (instance attributes, held by a geometry of our own to free)
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.InstancedBufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('color', new THREE.InstancedBufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkMat = keep(sparkMaterial(tex, instancedBufferAttribute(sparkGeo.attributes.position), instancedBufferAttribute(sparkGeo.attributes.color)));
  const sparks = new THREE.Sprite(sparkMat);
  sparks.count = SPARKS;
  sparks.frustumCulled = false;
  sparks.visible = false;
  parent.add(sparks);
  const sparkV = Array.from({ length: SPARKS }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, heat: 1 }));

  // plates of hull, tumbling out, glowing where they tore and cooling
  const shardMat = keep(new MeshStandardNodeMaterial({ color: '#ffffff', metalness: 0.75, roughness: 0.38, emissive: '#ff7a2a', emissiveIntensity: 3, side: THREE.DoubleSide }));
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
    const mesh = new THREE.InstancedMesh(quad, keep(new MeshBasicNodeMaterial({ map: puffTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), n);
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

  // what the place throws up that is its own (crash.js's)
  const flakeSet = withFlakes ? flakeMeshes(parent, { make: FLAKE_MATS, tier, upgrade, props: PROPS, map: flakeAtlas(), warm }) : null;
  const flakes = flakeSet ? createFlakes({ ...flakeSet }) : null;

  // coming back: the cruiser's portal, the others' ring of light
  const portalMat = keep(portalMaterial({ uT: uniform(0), uOpen: uniform(0) }));
  const portal = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), portalMat);
  portal.name = 'crash-portal';
  portal.visible = false;
  parent.add(portal);
  const ringMat = keep(new MeshBasicNodeMaterial({ color: new THREE.Color(2.2, 3, 5), vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }));
  const ring = new THREE.Mesh(keep(softRing()), ringMat);
  ring.visible = false;
  parent.add(ring);

  const fx = { hit: -1, arrive: -1, flashAt: -1, kind: null, flashSize: 1, flashColor: new THREE.Color(), body: null, spot: new THREE.Vector3(), spotAt: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  const moved = new THREE.Vector3();
  const faceQ = new THREE.Quaternion();
  const dustTint = new THREE.Color();
  // where the spot it hit is now, in the parent's space (held on the body, which goes round and turns)
  const spotNow = (v) => parent.worldToLocal(fx.body.localToWorld(v.copy(fx.spot)));
  const q = new THREE.Quaternion();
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
    // colour (a giant's), gas (a giant's clouds: the wave in its colour, no crater), flavour }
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
