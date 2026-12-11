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
// The sparks are streaks, lines on both renderers (crashSmoke.js). The
// smoke's colour and alpha are each instance's, a geometry attribute of
// four instanced: the WebGL material reads it as its vertex colours, the
// node one as an instanced attribute times its map.
// The portal was written premultiplied; the node material multiplies by
// the alpha itself where premultipliedAlpha is set, so the colour is
// divided out first (nothing under 0.004 is drawn at all, as before).

import * as THREE from 'three';
import { LineBasicNodeMaterial, MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { acos, clamp, dot, exp, float, instancedBufferAttribute, max, mix, normalize, positionGeometry, smoothstep, step, texture, uniform, uv, vec3 } from 'three/tsl';
import { swirl } from '../../lib/three/portalFxNodes';
import { sharpen } from '../../lib/three/textures';
import { createFlakes, createPlates, createPuffs, flakeMeshes, plateGeometry, puffTexture, softRing } from './crashBits';
import { SMOKE, SMOKE_COUNT, createSmoke, createStreaks, createTrails, smokeColours, streakGeometry } from './crashSmoke';
import { flakeAtlas } from './flakeAtlas';
import { PROPS, upgrade } from './meshyProps';

const SPARKS = 90;
const SHARDS = 18;
const FIRE = 16;
// a crash's fire (not the sun's): hot enough to bloom at its heart, not so hot that sixteen puffs
// of it added up wash the screen out (the smoke over it, crashSmoke.js, is what gives it a shape)
const FIRE_HEAT = 0.5;
const FIRE_RISE = 0.35;
// the crater: its fireball's scale times `of` across, as an angle on the body, at most `most` (a small
// body's as it was)
const CRATER = { of: 0.5, most: 0.05 };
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
  // (sized by its fireball, embers' glow a little over white at first: crash.js's)
  const size2 = u.uSize.mul(u.uSize);
  const crater = exp(ang.mul(ang).negate().div(size2));
  const halo = exp(ang.mul(ang).negate().div(size2.mul(7.2))).mul(0.1);
  const heat = exp(u.uAge.mul(-0.55));
  const hot = mix(vec3(0.3, 0.04, 0.01), vec3(1.7, 0.62, 0.16), heat);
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
  material.colorNode = c.rgb.div(max(c.a, 0.004));
  material.opacityNode = c.a;
  material.maskNode = c.a.greaterThanEqual(0.004);
  material.uniforms = u;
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
  const shellMat = keep(shellMaterial({ uDir: uniform(new THREE.Vector3(0, 0, 1)), uAge: uniform(0), uWave: uniform(new THREE.Color(1.6, 1.2, 0.9)), uCrater: uniform(1), uSize: uniform(CRATER.most) }));
  const shell = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 96, 48)), shellMat);
  shell.visible = false;

  // sparks: thrown out from the impact, each the streak of the way it flies (crashSmoke.js)
  const sparkGeo = keep(streakGeometry(SPARKS));
  const sparks = new THREE.LineSegments(sparkGeo, keep(new LineBasicNodeMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })));
  sparks.frustumCulled = false;
  sparks.visible = false;
  parent.add(sparks);
  const streaks = createStreaks(sparkGeo, sparks);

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
  const fire = createPuffs(fireMesh, { kind: 'fire' });
  // the smoke and the dust, laid over what's behind them by their own alpha, each instance its own (crashSmoke.js)
  const smokeGeo = keep(new THREE.PlaneGeometry(1, 1));
  smokeGeo.setAttribute('color', smokeColours(SMOKE_COUNT));
  const smokeMat = keep(new MeshBasicNodeMaterial({ depthWrite: false, transparent: true }));
  smokeMat.colorNode = texture(puffTex, uv()).mul(instancedBufferAttribute(smokeGeo.attributes.color));
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_COUNT);
  smokeMesh.name = 'crash-smoke';
  // (drawn after the glows under it, the shell's and the air's, or they're added over it and it's gone;
  // the fire and the sparks after it, burning in it)
  smokeMesh.renderOrder = 1;
  fireMesh.renderOrder = 2;
  sparks.renderOrder = 2;
  smokeMesh.frustumCulled = false;
  smokeMesh.visible = false;
  parent.add(smokeMesh);
  const smoke = createSmoke(smokeMesh);
  const trails = createTrails(plates, smoke);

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

  const fx = { hit: -1, arrive: -1, flashAt: -1, kind: null, flashSize: 1, flashFade: 5, flashColor: new THREE.Color(), body: null, spot: new THREE.Vector3(), spotAt: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  const moved = new THREE.Vector3();
  const eyeAt = new THREE.Vector3();
  const faceQ = new THREE.Quaternion();
  const dustTint = new THREE.Color();
  // where the spot it hit is now, in the parent's space (held on the body, which goes round and turns)
  const spotNow = (v) => parent.worldToLocal(fx.body.localToWorld(v.copy(fx.spot)));
  const q = new THREE.Quaternion();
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
      // (a flash, not a white-out: a crash's the size of its fireball's heart, gone in a fraction of a second)
      fx.flashSize = sun ? 2.4 : 0.3 + Math.min(radius, 12) * 0.07;
      fx.flashFade = sun ? 5 : 7;
      fx.flashColor.setRGB(...(sun ? [6, 2.8, 0.9] : [4, 2.4, 1.1]));
      if (colour) fx.flashColor.set(colour).multiplyScalar(4.5); // (a giant's clouds: its own colour)
      // (lifted clear of the ground by most of its size: half under it, the ground cut it off in a hard line)
      flash.position.copy(point).addScaledVector(normal, sun ? 0.12 : fx.flashSize * 0.45);
      flash.visible = true;
      // (how big the fire and the dust are: by the planet, within reason; the sun's its own)
      const scale = sun ? 1.6 : 0.3 + Math.min(radius, 12) * 0.08;
      fire.emit({ point, normal, scale: sun ? scale * 1.4 : scale, heat: sun ? 1.4 : FIRE_HEAT, rise: sun ? 0 : FIRE_RISE });
      // (on ground, a column of soot and the dust across the ground; off it, a ball of soot; a laser's spark, none)
      const ground = Boolean(body) && !sun;
      if (!sun) smoke.emit({ point, normal, scale, ground, gas, colour: colour ? dustTint.set(colour) : null, soot: radius >= SMOKE.least });
      else smoke.clear();
      if (flakes && !sun && flavour) flakes.emit({ point, normal, scale: scale * FLAKE_SCALE, flavour });
      fx.body = body && !sun ? body : null;
      if (fx.body) {
        fx.body.worldToLocal(parent.localToWorld(fx.spot.copy(point)));
        fx.spotAt.copy(point);
      }
      streaks.emit({ point, normal, ground, sun });
      // the hull: not from the sun, which takes it all
      if (sun) plates.clear();
      else plates.emit({ point, normal, scale: 0.6 + Math.min(radius, 12) * 0.04, ground });
      trails.start(!sun && radius >= SMOKE.least);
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
        shellMat.uniforms.uSize.value = Math.min(CRATER.most, (CRATER.of * scale) / Math.max(radius, 1e-3));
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
          streaks.shift(moved);
          plates.shift(moved);
          fire.shift(moved);
          smoke.shift(moved);
          flakes?.shift(moved);
        }
      }
      // (the billows face the camera: the parent's turn undone, then the camera's)
      if (camera) faceQ.copy(parent.getWorldQuaternion(q).invert().multiply(camera.quaternion));
      if (fireMesh.visible) busy = fire.step(dt, faceQ) || busy;
      if (flakes) busy = flakes.step(dt, faceQ) || busy;

      // the flash: up fast, then gone
      if (flash.visible) {
        const a = clock - fx.flashAt;
        const k = a < 0.08 ? a / 0.08 : Math.exp(-(a - 0.08) * fx.flashFade);
        flash.scale.setScalar(fx.flashSize * (0.4 + Math.min(1, a / 0.12) * 0.8));
        flashMat.color.copy(fx.flashColor).multiplyScalar(k);
        if (a > 1.2) flash.visible = false;
        busy = true;
      }

      if (sparks.visible) busy = streaks.step(dt) || busy;

      if (shards.visible) {
        busy = plates.step(dt) || busy;
        shardMat.emissiveIntensity = 3 * Math.exp(-(clock - fx.hit) * 1.4);
      }
      trails.step(dt);
      // (far to near from the camera, in the parent's space)
      if (smokeMesh.visible) busy = smoke.step(dt, faceQ, camera ? parent.worldToLocal(camera.getWorldPosition(eyeAt)) : null) || busy;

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
      if (colour) smoke.emit({ point, normal, scale: scale * 0.5, colour: dustTint.set(colour), soot: false });
    },
    // and carried on with the ring as it goes round (d: how far it went this frame)
    carry(d) {
      flakes?.shift(d);
      smoke.shift(d);
    },

    // what lights the smoke and the dust (crashSmoke.js's light): the scene's key, as it is where it flies
    light(o) {
      smoke.light(o);
    },

    dispose() {
      flakeSet?.dispose();
      shell.removeFromParent();
      for (const o of [flash, sparks, shards, fireMesh, smokeMesh, portal, ring]) o.removeFromParent();
      shards.userData.propGone = true;
      if (shards.userData.prop) shards.geometry.dispose();
      shards.dispose();
      fireMesh.dispose();
      smokeMesh.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}
