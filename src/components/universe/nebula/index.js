// The nebula renderer: every nebula on the map, the Veil, the Cradle and
// the Expanse's, drawn as a place fixed in the world. Far, a cloud is a
// few steps marched through its sphere (its true angle on the sky, no
// floor); near, many more, a finer tap of the gas and its young stars;
// inside, the same march from the eye. Every cloud is one instance of one
// draw, far to near. The pure rules are ./rules.js, the rows ../budget.js's, the gas
// ./volume.js's noise, made in code.
//
// The clouds nearest (the row's nearMax of them) are marched apart: each
// has a slot, a target of its own at a share of the frame each way (the
// row's scaleOut while it is seen whole, its smaller scale once it is near
// and takes more steps: rules.js's slotShare),
// drawn just before the clouds are (as three's Reflector draws its mirror:
// in the clouds' onBeforeRender, the frame's target put back after), and
// the clouds' draw reads the slot where that cloud's square is. So Astra's
// 146 steps, and the steps toward the star for the gas's shadows, are paid
// over a share of the pixels, and the frame's own draw is as light as it
// was. Every level marches the same gas (Astra's ionisation fronts, lit and
// shadowed alike): a lower one takes fewer steps.
//
// Inside a cloud nothing changes but where the ray starts: at the eye. A
// nebula is a few hundred atoms a cubic centimetre; what you see of it is
// the whole column of gas along the line of sight, never the gas at hand,
// so the march from the eye is the picture, and there is no edge to cross
// (layers of fog round the ship, which drew a milky wash and a jump as you
// came in, are gone). And a slot's march ends where the scene's depth says
// something is in the way: a ship or a rock in the cloud is veiled by the
// gas in front of it, not by the whole chord. The depth is the frame
// target's (post.js's, with a depthTexture); multisampled, it is the last
// frame's resolve, a frame behind, which the gas's softness hides.
//
// The clouds' state is absolute (the map's own doubles); each frame they
// are written round the camera (the mesh sits at the camera, so its
// modelViewMatrix, made in doubles, carries them camera-relative). One past
// the far plane is pulled in along its own direction and shrunk with it.
//
// createNebulae({ renderer, tier }) → { group, add(desc) → handle, remove(handle), move(handle, at), update(camera, t), setLevel(step), inside(position) → { id, depth } | null, list() → [{ id, at, r, form }], dispose() }
//   desc: { id, at: [x, y, z], r, colors: string[], seed, form?: 'cloud' | 'shell' | 'nursery' }
//   The same id added twice draws once, until each handle is removed; a
//   stale handle, or anything after dispose(), does nothing. The group goes
//   under the map; both materials are made here, hidden, so the map's
//   prepare compiles them before the first frame.

import * as THREE from 'three';
import { nebulaAtStep, nebulaBudget } from '../budget';
import { FORM_INDEX, columnOf, LIGHT_EVERY, LIMIT, MID_IN, MID_OUT, MID_STEPS, PAINT_IN, PAINT_OUT, adaptGain, checkDesc, detailAt, insideOf, midSteps, placement, seedOf, skyShare, slotFit, slotShare, stepsAt, youngStars } from './rules';
import { CLOUD_FRAG, CLOUD_VERT } from './shaders';
import { ABSORB, EMIT, PAINT_LIGHT } from './tone';
import { formUniforms, volumeTexture } from './uniforms';
import { SHADE, SHARP, nurserySources } from './nursery';
import { createNurseryTexture } from './nurseryTexture';
import { brickOf, createHoudiniShapes, houdiniBricks, shapeDefines, shapeShare, shapeTier } from './houdiniShape';


// a colour at full strength: its hue is the palette's, how bright is the gas's
const fullColour = (hex) => {
  const c = new THREE.Color(hex);
  return c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 1e-3));
};

const STAR_WHITE = new THREE.Color(0.85, 0.92, 1);
// a remnant's dead star: a young neutron star's surface, about a million kelvin, so a point of blue-white light
// brighter than the young stars round it (the nursery's ionising stars are drawn at [2.2, 2.55, 3.1])
export const REMNANT_CORE = Object.freeze([2.4, 2.75, 3.4]);

export function createNebulae({ renderer = null, tier = 'mid' } = {}) {
  const row = nebulaBudget(tier);
  const group = new THREE.Group();
  group.name = 'nebulae';
  const volume = volumeTexture(row.volume);
  const nurseryTexture = createNurseryTexture(volume);
  // (a preview, off unless the page asks: ?houdini=<member>[@<cloud id>],... stands Houdini bricks' columns in the clouds, houdiniShape.js)
  // (at the page's own level: on Ultra the tier handed in is High's, houdiniShape.js's shapeTier)
  const bricks = houdiniBricks();
  const brickOn = bricks.members.length > 0;
  const brickTier = shapeTier(brickOn, tier);
  const houdini = createHoudiniShapes(bricks, brickTier);
  renderer?.initTexture?.(volume);

  // ── the clouds: one instanced quad, row.drawn clouds and their stars ──
  const cap = row.drawn * (1 + row.stars);
  const quad = new THREE.PlaneGeometry(2, 2);
  const ATTRIBUTES = [['aCentre', 3], ['aRadius', 1], ['aDist', 1], ['aDetail', 1], ['aKind', 1], ['aC0', 3], ['aC1', 3], ['aC2', 3], ['aSeed', 4], ['aSteps', 2], ['aSlot', 1], ...(brickOn ? [['aBrick', 2]] : [])];
  const instanced = (count) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    const at = {};
    for (const [name, size] of ATTRIBUTES) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      at[name] = a;
    }
    g.instanceCount = 0;
    return { geo: g, at };
  };
  const { geo, at: A } = instanced(cap);
  const defines = { NEB_MAX_STEPS: row.nearSteps, NEB_LIGHT_STEPS: row.lightSteps, NEB_LIGHT_EVERY: LIGHT_EVERY, NEB_STAR_STEPS: row.starSteps, NEB_SHADE: SHADE.toFixed(3), NEB_SHARP: SHARP.toFixed(1), NEB_FAR_IN: PAINT_IN.toFixed(3), NEB_FAR_OUT: PAINT_OUT.toFixed(3), NEB_PAINT_LIGHT: PAINT_LIGHT.toFixed(3), ASTRA_NURSERY: 1, ...shapeDefines(bricks, brickTier) };
  // (one set of uniforms, the frame's draw and the slots' both read it; the
  // scene's depth and the slot's size the slots' alone: a frame with no depth
  // of its own reads `farthest`, one texel at the far plane)
  const farthest = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  farthest.needsUpdate = true;
  const shared = { uDepth: { value: farthest }, uNearFar: { value: new THREE.Vector2(0.1, 1000) }, uSlotSize: { value: new THREE.Vector2(1, 1) }, uVolume: { value: volume }, ...nurseryTexture.uniforms, ...houdini.uniforms, ...formUniforms(), uEmit: { value: EMIT }, uAbsorb: { value: ABSORB }, uViewport: { value: new THREE.Vector2(1, 1) }, uScale: { value: 500 }, uTime: { value: 0 }, uGain: { value: 1 }, uSlots: { value: 1 }, uStepCap: { value: row.nearSteps } };
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
  const mat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    defines,
    uniforms: { ...shared, uMarch0: { value: null }, uMarch1: { value: null }, uMarchUsed0: { value: new THREE.Vector2(1, 1) }, uMarchUsed1: { value: new THREE.Vector2(1, 1) } },
    side: THREE.DoubleSide, // (the square facing the view is wound either way round)
    depthTest: true,
    ...blend,
  });
  const clouds = new THREE.Mesh(geo, mat);
  clouds.name = 'nebula-clouds';
  clouds.frustumCulled = false;
  clouds.renderOrder = -5;
  clouds.visible = false;
  group.add(clouds);

  // ── the slots: a near cloud marched in a target of its own ──
  const marchMat = new THREE.ShaderMaterial({ vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, defines: { ...defines, NEB_MARCH_PASS: 1 }, uniforms: shared, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const marchScene = new THREE.Scene();
  marchScene.matrixWorldAutoUpdate = false;
  const slots = Array.from({ length: Math.min(2, row.nearMax) }, (_, k) => {
    const one = instanced(1);
    one.geo.instanceCount = 1;
    const mesh = new THREE.Mesh(one.geo, marchMat);
    mesh.name = `nebula-slot-${k}`;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    marchScene.add(mesh);
    return { ...one, mesh, target: null, used: false, share: row.scaleOut, uniform: mat.uniforms[`uMarch${k}`], drawn: mat.uniforms[`uMarchUsed${k}`] };
  });
  // (hidden, never drawn here: under the map so its prepare compiles the slots' program too)
  const warm = new THREE.Mesh(slots[0].geo, marchMat);
  warm.name = 'nebula-march';
  warm.frustumCulled = false;
  warm.visible = false;
  group.add(warm);
  quad.dispose(); // (its buffers live on in the instanced geometries)

  // a star's size is in pixels: how many a unit is at a distance of one;
  // and the near clouds marched into their slots before the frame reads them
  const px = new THREE.Vector2();
  const clear = new THREE.Color();
  clouds.onBeforeRender = (r, scene, camera) => {
    const target = r.getRenderTarget();
    if (target) px.set(target.width, target.height);
    else r.getDrawingBufferSize(px);
    shared.uViewport.value.copy(px);
    shared.uScale.value = (px.y / 2) * (camera.projectionMatrix.elements[5] || 1);
    // A probe's capture (skyReflect.js's cube round the ship, a face a frame)
    // is another camera and a small square: its clouds are marched in its
    // own pixels, in no more than the steps a cloud past its near reach
    // takes, and the slots are left as the frame last drew them.
    const probe = target?.isWebGLCubeRenderTarget === true;
    shared.uSlots.value = probe ? 0 : 1;
    shared.uStepCap.value = probe ? MID_STEPS : row.nearSteps;
    if (probe || !slots.some((s) => s.used)) return;
    shared.uDepth.value = target?.depthTexture ?? farthest;
    shared.uNearFar.value.set(camera.near, camera.far);
    const face = r.getActiveCubeFace?.() ?? 0;
    const mip = r.getActiveMipmapLevel?.() ?? 0;
    // (the frame's own state, put back after: its counts go on through the slots' draws)
    const kept = { autoClear: r.autoClear, xr: r.xr.enabled, shadows: r.shadowMap.autoUpdate, alpha: r.getClearAlpha(), reset: r.info.autoReset };
    r.info.autoReset = false;
    r.getClearColor(clear);
    r.xr.enabled = false;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    r.setClearColor(0x000000, 0);
    for (const slot of slots) {
      if (!slot.used) continue;
      const w = Math.max(1, Math.round(px.x * slot.share));
      const h = Math.max(1, Math.round(px.y * slot.share));
      // (made at the most it has been asked for and never smaller: the pace's sharpness takes the frame down and up a
      // step at a time, and a slot made again each time was a target allocated and the chip waited on, mid-frame)
      if (!slot.target) {
        slot.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
        slot.target.texture.name = slot.mesh.name;
        slot.uniform.value = slot.target.texture;
      } else if (slot.target.width < w || slot.target.height < h) slot.target.setSize(Math.max(w, slot.target.width), Math.max(h, slot.target.height));
      // (marched in a corner of it, the frame's share at the pace's step: rules.js's slotFit)
      const dw = Math.max(1, Math.round(w * fit));
      const dh = Math.max(1, Math.round(h * fit));
      slot.target.viewport.set(0, 0, dw, dh);
      slot.target.scissor.set(0, 0, dw, dh);
      slot.target.scissorTest = dw < slot.target.width || dh < slot.target.height;
      slot.drawn.value.set(dw, dh);
      slot.mesh.matrixWorld.copy(clouds.matrixWorld);
      shared.uSlotSize.value.set(dw, dh);
      for (const other of slots) other.mesh.visible = other === slot;
      r.setRenderTarget(slot.target);
      r.clear(true, false, false);
      r.render(marchScene, camera);
    }
    for (const slot of slots) slot.mesh.visible = false;
    r.setRenderTarget(target, face, mip);
    r.setClearColor(clear, kept.alpha);
    r.autoClear = kept.autoClear;
    r.xr.enabled = kept.xr;
    r.shadowMap.autoUpdate = kept.shadows;
    r.info.autoReset = kept.reset;
  };

  // ── the clouds known: id → { desc, colours, seed, form, stars, handles } ──
  const entries = new Map();
  const handles = new Map(); // handle → id
  let nextHandle = 1;
  let disposed = false;
  let paced = row; // (the row at the quality step: its near steps alone)
  let pacedStep = 0;
  let fit = 1; // (how much of its slot, each way, a slotted cloud is marched in at that step: rules.js's slotFit)

  function add(desc) {
    const d = checkDesc(desc);
    const h = nextHandle++;
    if (disposed) return h;
    let e = entries.get(d.id);
    if (!e) {
      e = { desc: d, colours: d.colors.map(fullColour), seed: seedOf(d.seed), form: FORM_INDEX[d.form], stars: null, count: 0 };
      entries.set(d.id, e);
    }
    e.count++;
    handles.set(h, d.id);
    return h;
  }

  function remove(handle) {
    const id = handles.get(handle);
    if (id === undefined) return;
    handles.delete(handle);
    const e = entries.get(id);
    if (e && --e.count <= 0) entries.delete(id);
  }

  // a near cloud's young stars, made the first time it comes near
  const starsOf = (e) => {
    if (e.stars) return e.stars;
    // (a nursery's and a diffuse cloud's gas are lit from three stars inside them, nursery.js's sources: they are drawn
    // where they are, and the young stars round them crowd about them; a cloud lit by stars no one could see was a lamp
    // with no bulb)
    const sources = e.form === FORM_INDEX.nursery || e.form === FORM_INDEX.cloud ? nurserySources(e.seed) : null;
    e.stars = youngStars(e.desc, row.stars).map((s, i) => {
      const c = STAR_WHITE.clone().lerp(e.colours[s.pal], 0.2).multiplyScalar(s.bright);
      if (sources) {
        const core = i < sources.length;
        const base = sources[i % sources.length];
        const at = base.map((v, k) => v * e.desc.r + (core ? 0 : s.at[k] * 0.42));
        const size = core ? Math.max(s.size, e.desc.r * 0.017) : s.size;
        return { at, size, core, colour: core ? [2.2, 2.55, 3.1] : [c.r, c.g, c.b] };
      }
      // (a remnant's first star is what the supernova left at its middle: a neutron star, a point hotter and bluer than
      // any star round it, the shell's light its own shock's, never this star's; REMNANT_CORE)
      if (e.form === FORM_INDEX.shell && i === 0) return { at: [0, 0, 0], size: s.size, core: true, colour: [...REMNANT_CORE] };
      return { at: s.at, size: s.size, colour: [c.r, c.g, c.b] };
    });
    return e.stars;
  };

  const camWorld = new THREE.Vector3();
  const camMap = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const groupScale = new THREE.Vector3();
  const seen = [];
  let lastInside = null;

  function update(camera, t = 0) {
    if (disposed || !camera) return;
    // the scene's clock (still under reduced motion): the gas breathes and drifts on it
    mat.uniforms.uTime.value = t;
    camera.getWorldPosition(camWorld);
    group.updateWorldMatrix(true, false);
    camMap.copy(camWorld);
    group.worldToLocal(camMap);
    const cam = [camMap.x, camMap.y, camMap.z];
    clouds.position.copy(camMap);
    const limit = camera.far * LIMIT;
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProj, camera.coordinateSystem);
    group.getWorldScale(groupScale);
    const unit = groupScale.x;

    // which are in view, the nearest row.drawn of them
    seen.length = 0;
    for (const e of entries.values()) {
      const p = placement(e.desc.at, e.desc.r, cam, limit);
      sphere.center.set(camMap.x + p.centre[0], camMap.y + p.centre[1], camMap.z + p.centre[2]).applyMatrix4(group.matrixWorld);
      sphere.radius = p.radius * unit;
      if (!frustum.intersectsSphere(sphere)) continue;
      seen.push({ e, p, detail: 0 });
    }
    seen.sort((a, b) => a.p.dist - b.p.dist);
    // (the eye adapted to the glow round it: the most of the sky any cloud fills, rules.js's adaptGain)
    let share = 0;
    for (const e of entries.values()) share = Math.max(share, skyShare(Math.hypot(e.desc.at[0] - cam[0], e.desc.at[1] - cam[1], e.desc.at[2] - cam[2]), e.desc.r) * columnOf(e.desc.form));
    shared.uGain.value = adaptGain(share);
    if (seen.length > row.drawn) seen.length = row.drawn;
    for (let i = 0; i < Math.min(row.nearMax, seen.length); i++) seen[i].detail = detailAt(seen[i].p.dist, seen[i].e.desc.r);

    // which one holds the camera (the HUD's and the ship's to know: the march needs nothing told)
    const live = [];
    for (const e of entries.values()) live.push({ id: e.desc.id, at: e.desc.at, r: e.desc.r, form: e.desc.form, seed: e.seed });
    lastInside = insideOf(live, cam);

    // written far to near (one draw blends in instance order)
    let n = 0;
    const put = (name, i, ...v) => A[name].array.set(v, i * A[name].itemSize);
    for (const slot of slots) slot.used = false;
    for (let k = seen.length - 1; k >= 0; k--) {
      const { e, p, detail } = seen[k];
      const [c0, c1, c2] = e.colours;
      const ionised = e.form <= FORM_INDEX.nursery;
      // A large volume can still fill the view beyond the young stars'
      // detail range. Keep its filaments resolved out to four radii, then
      // taper to the far budget. The current quality step caps both.
      const size = ionised ? 1 - THREE.MathUtils.smoothstep(p.dist / e.desc.r, MID_IN, MID_OUT) : 0;
      // (the clouds nearest have a slot each, while there is more than the far steps to march)
      const slot = k < slots.length && (detail > 0 || size > 0) ? k : -1;
      const minimum = THREE.MathUtils.lerp(paced.farSteps, midSteps(paced, slot >= 0), size);
      put('aCentre', n, ...p.centre);
      put('aRadius', n, p.radius);
      put('aDist', n, p.dist);
      put('aDetail', n, detail);
      put('aKind', n, 0);
      put('aC0', n, c0.r, c0.g, c0.b);
      put('aC1', n, c1.r, c1.g, c1.b);
      put('aC2', n, c2.r, c2.g, c2.b);
      put('aSeed', n, ...e.seed, e.form);
      // A cloud with a slot is marched at its near steps all the way in, from the 12 radii it takes one to its heart:
      // a count that grew as the eye came in moved every sample along every ray each time it changed, and the gas's
      // grain was sliced anew in that frame (the owner: they "flicker as your ship gets close"; 3 to 8 times the
      // frame's reversals at each change, the Veil on Low, scripts/nebula-approach.mjs and
      // docs/superpowers/evidence/deep-space/2026-12-16-the-flicker-on-approach.md). No dearer than inside: a march
      // costs its steps over the pixels the cloud covers, few while it is far. And so its slot's share is one, too
      // (rules.js's slotShare at the near steps): a slot resized is a frame sampled anew. Nor does the pace's step
      // change them: it was the same slicing anew each time it stepped, and back as it tried to climb (Low, at two
      // radii from the Veil, 3,485 pixels jumped and came back at each step); the step marches the cloud in fewer of
      // its slot's pixels instead, at the same cost (rules.js's slotFit).
      const steps = slot >= 0 ? row.nearSteps : Math.max(stepsAt(detail, paced), Math.round(minimum));
      put('aSteps', n, steps, p.scale);
      put('aSlot', n, slot);
      // (the Houdini brick this cloud takes, houdiniShape.js's brickOf: -1 for none)
      const brick = brickOn ? brickOf(bricks, e.desc.id, e.form === FORM_INDEX.nursery) : -1;
      // (and its fill in this cloud: its true size against the cloud's, houdiniShape.js's fillOf)
      if (brickOn) put('aBrick', n, brick, brick >= 0 ? houdini.fill(brick, e.desc.r) : 0);
      if (slot >= 0) {
        // (the same cloud, alone, for its slot's draw; the more steps it takes, the smaller its slot)
        const one = slots[slot];
        one.used = true;
        // (one size whatever the pace's step: the pace stepping down near a cloud took the near steps down, and the
        // slot with them, a target near 4K made again; late frames stepped it again, and back. The RTX 5090 on Ultra:
        // stalls of up to 2.6 s at the edge and inside, the textures in memory climbing)
        one.share = shapeShare(brick >= 0 && houdini.ready(brick), brickTier, slotShare(row, row.nearSteps));
        for (const [name, width] of ATTRIBUTES) {
          one.at[name].array.set(A[name].array.subarray(n * width, (n + 1) * width));
          one.at[name].needsUpdate = true;
        }
      }
      n++;
      if (ionised) nurseryTexture.load();
      if (brick >= 0) houdini.load(brick);
      const light = e.form === FORM_INDEX.nursery || e.form === FORM_INDEX.cloud ? size : 0;
      if (detail <= 0 && light <= 0) continue;
      for (const s of starsOf(e)) {
        if (!s.core && detail <= 0) break;
        put('aCentre', n, p.centre[0] + s.at[0] * p.scale, p.centre[1] + s.at[1] * p.scale, p.centre[2] + s.at[2] * p.scale);
        put('aRadius', n, 0);
        put('aDist', n, Math.max(1e-3, p.dist));
        put('aDetail', n, s.core ? Math.max(detail, light) : detail);
        put('aKind', n, s.core ? 2 : ionised ? 1.5 : 1);
        put('aC0', n, ...s.colour);
        if (ionised) {
          put('aSeed', n, ...e.seed, e.form);
          put('aC1', n, s.at[0] / e.desc.r, s.at[1] / e.desc.r, s.at[2] / e.desc.r);
          put('aC2', n, (cam[0] - e.desc.at[0]) / e.desc.r, (cam[1] - e.desc.at[1]) / e.desc.r, (cam[2] - e.desc.at[2]) / e.desc.r);
        }
        put('aSteps', n, 0, s.size);
        put('aSlot', n, -1);
        if (brickOn) put('aBrick', n, -1, 0);
        n++;
      }
    }
    geo.instanceCount = n;
    clouds.visible = n > 0;
    if (n) for (const a of Object.values(A)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  // which cloud holds a point of the map (its own coordinates), and how deep: the HUD's, and on the group for a check
  // in the page (scripts/nebula-check.mjs's `heart` finds where the gas begins on its way in)
  const inside = (position) => (disposed ? null : position ? insideOf([...entries.values()].map((e) => ({ id: e.desc.id, at: e.desc.at, r: e.desc.r, form: e.desc.form, seed: e.seed })), position) : lastInside);
  group.userData.inside = inside;
  // every cloud drawn, a copy of what it was added with (scripts/nebula-sheet.mjs finds each one by it to frame it)
  const list = () => (disposed ? [] : [...entries.values()].map((e) => ({ id: e.desc.id, at: [...e.desc.at], r: e.desc.r, form: e.desc.form ?? 'cloud' })));
  group.userData.list = list;
  // lib/three/pace's quality step: the work its fewer near steps shed (../budget.js's nebulaAtStep), shed from a slotted
  // cloud's pixels and never its steps (rules.js's slotFit); on the group too, so a check in the
  // page can hold a step and read which one it is drawn at (scripts/nebula-approach.mjs)
  function setLevel(step) {
    pacedStep = Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0;
    paced = nebulaAtStep(row, pacedStep);
    fit = slotFit(row, paced);
  }
  group.userData.setLevel = setLevel;
  group.userData.level = () => pacedStep;

  return {
    group,
    add,
    remove,
    // (a cloud that drifts, lane 4a's ion storms: its middle moved, the same cloud)
    move(handle, at) {
      const e = entries.get(handles.get(handle));
      if (e) e.desc.at = [at[0], at[1], at[2]];
    },
    update,
    // lib/three/pace's quality step: the work its fewer near steps shed, from a slotted cloud's pixels (setLevel)
    setLevel,
    inside,
    list,
    dispose() {
      if (disposed) return;
      disposed = true;
      entries.clear();
      handles.clear();
      group.removeFromParent();
      geo.dispose();
      mat.dispose();
      marchMat.dispose();
      for (const slot of slots) {
        slot.geo.dispose();
        slot.target?.dispose();
        slot.uniform.value = null;
      }
      farthest.dispose();
      volume.dispose();
      nurseryTexture.dispose();
      houdini.dispose();
    },
  };
}
