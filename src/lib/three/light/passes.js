// The post chain as data (post.js) built into the node renderer's
// RenderPipeline: the one place the display addons are imported, each only
// when a chain names it. src/runtime/webgpu.js's buildPostProcessing hands
// a chain here when it holds a kind post.js's NODE_PASSES lists.
//
// The scene pass writes what the screen-space passes read, as three's own
// examples do: its colour, depth, view normals packed into eight bits, the
// diffuse colour (SSGI's bounce), velocity (TRAA) and metalness and
// roughness (SSR). Only what the chain reads is written.
//
// Each pass, in the chain's order, takes the colour so far:
// - ssgi: colour × its AO (unless an `ao` pass follows) + diffuse × its GI;
//   `denoise` after it filters the GI and composites again;
// - ao: GTAO at half resolution, denoised unless TRAA follows (or `denoise`), multiplied in;
// - ssr: its reflection added (rgb already weighted; non-metals left out, SSRNode's default; and, lane N3, anything at or over the row's roughnessCutoff, its metalness masked);
// - volumes: the level's volumetric cones and glows (volumetrics.js), their
//   quarter-resolution pass brought up over the depth and added;
// - fog: the record's forward light scattering added, its participating
//   media (when on) marched at FOG_SCALE and brought up over the depth
//   (fog.js's fogVolume);
// - bloom: added, the house's numbers unless the pass says; the record's
//   five Gaussians (grade.js) as BloomNode's five mips, each tinted by the
//   pass's `tints` (the record's weight × colour over the node's own factor);
// - godrays: the lit haze added faintly in the sun's colour;
// - lensflare: the bloom's ghosts, blurred, added; with the record's sun
//   flare, scaled by its alpha curves at the sun's disc (flare.js);
// - dof: DepthOfFieldNode at the cinematic camera's focus and range;
// - motionBlur: MotionBlur over the camera's own motion (the depth
//   reprojected through last frame's view and projection), times the
//   record's MotionBlurScale;
// - grade: a world's own grade (the galaxy surface's FINAL: its exposure,
//   shoulder, encoding, vignette and the rest), a node the pass makes from
//   the picture so far as a texture (`node(texture)`); it shows the picture
//   (encoded), so what follows is shown as it is and the pipeline's own
//   transform is off;
// - tonemap (the record's, lane Q6): the picture tone-mapped by the pass's
//   method ('linear': the renderer's exposure, then a clamp to 0…1;
//   'neutral': three's Neutral at the renderer's exposure), still
//   linear; what follows is then encoded only (no second tone map), the
//   pipeline's own transform off;
// - lut: the grading LUT (a Data3DTexture) applied to the tone-mapped,
//   encoded picture; after a `tonemap` pass, to its linear 0…1 picture (the
//   game's HDR LUT reads 0…ColorGradingMaxHdrValue, 1 on Hoth: read over
//   the encoded picture, Hoth's curve sends all above 0.875 to white, the
//   painted sky with it), encoded after;
// - traa or smaa: the anti-aliasing; SMAA on the picture as shown, TRAA
//   before the output transform unless a LUT came first.
// - upscale (fidelity lane U): with one in the chain, the scene pass and
//   every pass that sizes itself from the drawing buffer (SSGI, GTAO, SSR,
//   bloom, god rays, the flare, SMAA) draw at its `scale` of the screen,
//   and a composite a pass must read as a texture is drawn at that scale
//   too; then FSR1Node (EASU and RCAS) or TAAUNode (the jittered history
//   resolved at the screen's size, the anti-aliasing too) brings the
//   picture up to the drawing buffer. Lane V's volumes and fog keep their
//   own quarter of the screen.
// - sharpen (GPU-first lane N2): SharpenNode, RCAS at the pass's
//   `sharpness` (stops: post.js's sharpenFor), on TAAU's picture at the
//   screen's size.
// Under a reversed depth buffer (renderer.reversedDepthBuffer: lane N2,
// WebGPU), the depth every screen-space pass reads is the standard one,
// drawn once into a 32-bit float target as 1 − depth (the two are exact
// complements): r186's SSGI, GTAO, SSR, the denoiser, getViewPosition, the
// fog and the flare all take 1 as the sky. TRAA and TAAU read the reversed
// buffer themselves and get it as it is.
// A chain with TRAA or TAAU draws its scene pass single-sampled (post.js's
// antialias): the pass otherwise takes the renderer's 4 samples, which
// neither temporal pass wants.
//
// buildChain(renderer, passes) → Promise<{ pipeline, nodes, parts: { scenePass, bloom }, dispose }>

import { BLOOM } from '../bloom.js';
import { houseGlow } from '../bloomNode.js';
import { OCCLUDER_DISC, OCCLUDER_TAPS } from './flare.js';
import { fogVolume } from './fog.js';
import { antialias } from './post.js';
import { loadThree } from './three.js';
import { aoMultiBounceNode } from '../../../astra/light/gtaoNode.js';
import { agxToneMapNode } from '../filmTone.js';

const ADDONS = {
  ssgi: () => import('three/addons/tsl/display/SSGINode.js'),
  denoise: () => import('three/addons/tsl/display/DenoiseNode.js'),
  ao: () => import('three/addons/tsl/display/GTAONode.js'),
  ssr: () => import('three/addons/tsl/display/SSRNode.js'),
  bloom: () => import('three/addons/tsl/display/BloomNode.js'),
  godrays: () => import('three/addons/tsl/display/GodraysNode.js'),
  lensflare: () => Promise.all([import('three/addons/tsl/display/LensflareNode.js'), import('three/addons/tsl/display/GaussianBlurNode.js')]).then(([a, b]) => ({ ...a, ...b })),
  lut: () => import('three/addons/tsl/display/Lut3DNode.js'),
  motionBlur: () => import('three/addons/tsl/display/MotionBlur.js'),
  dof: () => import('three/addons/tsl/display/DepthOfFieldNode.js'),
  traa: () => import('three/addons/tsl/display/TRAANode.js'),
  fsr1: () => import('three/addons/tsl/display/FSR1Node.js'),
  taau: () => import('three/addons/tsl/display/TAAUNode.js'),
  smaa: () => import('three/addons/tsl/display/SMAANode.js'),
  sharpen: () => import('three/addons/tsl/display/SharpenNode.js'),
};

// The record's sun flare's alpha at the sun's screen disc: OCCLUDER_TAPS
// depths within OCCLUDER_DISC of the sun's screen position, the share not at
// the far plane (the sky's) the coverage; each element's alpha curves at
// that coverage and at the sun's distance from the centre, the brightest
// taken (flare.js's flareAt, in the shader); 0 when the sun is behind.
function flareAlpha(tsl, THREE, p, depth, camera) {
  const { uniform, float, vec2, clamp, max, select, Fn } = tsl;
  const at = new THREE.Vector4();
  const dir = new THREE.Vector3(...p.sunDir).normalize();
  const v = new THREE.Vector4();
  const sun = uniform(at).onRenderUpdate(() => {
    v.set(dir.x, dir.y, dir.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    const w = Math.max(1e-6, v.w);
    at.set((v.x / w) * 0.5 + 0.5, (v.y / w) * 0.5 + 0.5, v.w, camera.aspect ?? 1);
    return at;
  });
  return Fn(() => {
    const uv = vec2(sun.x, sun.y.oneMinus());
    const covered = float(0).toVar();
    for (let i = 0; i < OCCLUDER_TAPS; i++) {
      const a = (i / OCCLUDER_TAPS) * Math.PI * 2;
      const r = OCCLUDER_DISC * Math.sqrt((i + 0.5) / OCCLUDER_TAPS);
      const tap = uv.add(vec2(Math.cos(a) * r, Math.sin(a) * r).div(vec2(sun.w, 1)));
      covered.addAssign(select(depth.sample(tap).r.lessThan(0.99999), float(1), float(0)));
    }
    const o = covered.div(OCCLUDER_TAPS);
    const s = clamp(uv.sub(0.5).length().mul(2), 0, 1);
    const c = (k, t) => {
      const [x, y, z, w] = k;
      return t.mul(x).add(y).mul(t).add(z).mul(t).add(w);
    };
    let alpha = float(0);
    for (const e of p.flare.elements) alpha = max(alpha, clamp(c(e.alphaOccluder, o), 0, 1).mul(clamp(c(e.alphaScreen, s), 0, 1)));
    return select(sun.z.greaterThan(0), alpha.mul(p.flare.dimmer), float(0));
  })();
}

// Where each pixel was on the screen a frame ago, from the camera alone: its
// world position (the depth through this frame's inverse projection and
// the camera's world matrix) through last frame's view-projection; the
// motion in UV, as MotionBlur takes it.
function cameraVelocity(tsl, THREE, depth, camera) {
  const { uniform, vec2, vec4, getViewPosition, screenUV } = tsl;
  const cur = new THREE.Matrix4();
  const prev = new THREE.Matrix4();
  let first = true;
  const prevU = uniform(prev).onFrameUpdate(() => {
    if (first) cur.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    prev.copy(cur);
    cur.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    first = false;
    return prev;
  });
  const projInv = uniform(camera.projectionMatrixInverse);
  const world = uniform(camera.matrixWorld);
  const view = getViewPosition(screenUV, depth.sample(screenUV).r, projInv);
  const clip = prevU.mul(world.mul(vec4(view, 1)));
  const ndc = clip.xy.div(clip.w.max(1e-6));
  const was = vec2(ndc.x.mul(0.5).add(0.5), ndc.y.mul(-0.5).add(0.5));
  return screenUV.sub(was);
}

// The standard depth from a reversed buffer: 1 − depth, each texel as it
// is (nearest, 32 bits: a half float would band the far half of a 2 km
// map), at the scene pass's own resolution.
export function standardDepth(tsl, THREE, raw, under = 1) {
  const n = tsl.rtt(raw.sample(tsl.screenUV).r.oneMinus(), null, null, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, resolutionScale: under });
  n.isStandardDepth = true;
  return n;
}

// What a scene pass's colour targets cost a sample on WebGPU, by the spec's
// render-target byte costs (not the texel's size: rgba8unorm counts 8), so
// a chain's targets are held under the default maxColorAttachmentBytesPerSample
// of 32. textures: [{ channels: 1 | 2 | 4, half: bool }].
export const MRT_RG = true;
// the frame's meter (a render pass's `meter`, apply.js's): the log luminance of the scene's own colour
// over the middle `spot` of the screen (the record's SpotMeterScale), drawn each frame into this many texels
export const METER_SIZE = [32, 18];
export const ATTACHMENT_LIMIT = 32;
export const attachmentCost = (textures) => textures.reduce((sum, t) => sum + (t.channels === 1 ? (t.half ? 2 : 1) : t.channels === 2 ? (t.half ? 4 : 2) : 8), 0);

export async function buildChain(renderer, passes) {
  const kinds = new Set(passes.map((p) => p.kind));
  // (GTAO without TRAA is filtered by DenoiseNode, as three's AO example does)
  if (kinds.has('ao') && (!kinds.has('traa') || passes.some((p) => p.kind === 'ao' && p.denoise))) kinds.add('denoise');
  // the internal resolution: the upscale's scale, else the screen's
  const up = passes.find((p) => p.kind === 'upscale' && p.enabled !== false && p.scale < 1) ?? null;
  const under = up ? up.scale : 1;
  if (up) kinds.add(up.upscaler);
  const { THREE, tsl } = await loadThree();
  const mods = {};
  await Promise.all([...kinds].filter((k) => ADDONS[k]).map(async (k) => (mods[k] = await ADDONS[k]())));
  const { pass, mrt, output, normalView, packNormalToRGB, unpackRGBToNormal, diffuseColor, velocity, metalness, roughness, vec2, vec3, vec4, sample, texture3D } = tsl;
  const Pipeline = THREE.RenderPipeline ?? THREE.PostProcessing;
  const pipeline = new Pipeline(renderer);
  const nodes = []; // (made here, disposed here)
  const keep = (n) => (nodes.push(n), n);
  const needs = {
    normal: ['ssgi', 'denoise', 'ao', 'ssr'].some((k) => kinds.has(k)),
    diffuse: kinds.has('ssgi'),
    velocity: kinds.has('traa') || up?.upscaler === 'taau',
    metalRough: kinds.has('ssr'),
  };
  const aoFollows = kinds.has('ao');
  const g = {};
  let node = null;

  // The grade and SMAA work on the picture as shown: the first of them
  // takes the tone mapping and the sRGB encoding into the chain
  // (renderOutput) and the pipeline's own transform is switched off, as
  // three's LUT and SMAA examples do. A LUT on linear HDR clamps every
  // bright pixel to its last cell.
  // (after a `tonemap` pass the picture is tone-mapped already: the encoding only)
  let shown = false;
  let toned = false;
  let graded = false; // (the LUT read the gamma-encoded picture: its output is the display value)
  const display = (n) => {
    if (shown) return n;
    shown = true;
    pipeline.outputColorTransform = false;
    return toned ? tsl.renderOutput(n, THREE.NoToneMapping, renderer.outputColorSpace ?? THREE.SRGBColorSpace) : tsl.renderOutput(n);
  };
  // SSGINode draws two attachments: its occlusion (getAONode) and its
  // bounce (getGINode). Composited as three's example does: the colour
  // darkened by the occlusion, plus the diffuse colour lit by the bounce.
  // (Read as one texture, the node is its first attachment, the occlusion,
  // and the "bounce" was the diffuse added back whole: the laptop's Hoth
  // shot lifted from 0.52 to 0.75 mean luminance whatever the GI strength.)
  // A node that sizes itself from the drawing buffer, held at `under` of it;
  // and a composite read as a texture, drawn at `under` (convertToTexture's
  // target is the screen's size).
  const lower = (n) => {
    if (under < 1) {
      const set = n.setSize.bind(n);
      n.setSize = (w, h) => set(Math.max(1, Math.floor(w * under)), Math.max(1, Math.floor(h * under)));
    }
    return n;
  };
  const toTexture = (n) => (under < 1 && !n.isTextureNode && !n.isSampleNode && !n.isPassNode ? keep(tsl.rtt(n, null, null, { resolutionScale: under })) : tsl.convertToTexture(n));
  // (lighting engine v2: the occlusion by the multi-bounce fit, the albedo's own, as the GTAO pass below has it,
  // so a sandstone or gold crevice deepens warm, not grey; its AO is one channel)
  const composeGI = (base, { ao, gi }) => vec4(aoFollows ? base.rgb : base.rgb.mul(aoMultiBounceNode(ao.r, g.diffuse.rgb)), base.a).add(vec4(g.diffuse.rgb.mul(gi.rgb), 0));

  for (const p of passes) {
    if (p.enabled === false) continue;
    if (p.kind !== 'render' && !node) throw new Error(`a ${p.kind} pass needs a render pass first`);
    switch (p.kind) {
      case 'render': {
        const scenePass = keep(pass(p.scene, p.camera, p.antialias === false || !antialias(passes) ? { samples: 0 } : {}));
        if (under < 1) scenePass.setResolutionScale(under);
        const outs = { output };
        if (needs.normal) outs.normal = packNormalToRGB(normalView);
        if (needs.diffuse) outs.diffuse = diffuseColor;
        if (needs.velocity) outs.velocity = velocity;
        if (needs.metalRough) outs.metalRough = vec2(metalness, roughness);
        if (Object.keys(outs).length > 1) scenePass.setMRT(mrt(outs));
        // (eight bits are enough for what is not colour)
        for (const k of ['normal', 'diffuse', 'metalRough']) if (outs[k]) scenePass.getTexture(k).type = THREE.UnsignedByteType;
        // Two channels where two are written: WebGPU charges a pass's colour
        // targets by the spec's byte cost (rgba8 and rgba16f cost 8 each,
        // rg8 2, rg16f 4) against a default limit of 32 a sample, and the
        // five targets at four channels each cost 40, which a real chip
        // refuses (the laptop's 5090 did: a black frame). At two channels
        // the five cost 30 (attachmentCost).
        if (MRT_RG && outs.metalRough) scenePass.getTexture('metalRough').format = THREE.RGFormat;
        if (MRT_RG && outs.velocity) {
          scenePass.getTexture('velocity').format = THREE.RGFormat;
          scenePass.getTexture('velocity').type = THREE.HalfFloatType;
        }
        g.camera = p.camera;
        g.color = scenePass.getTextureNode('output');
        g.rawDepth = scenePass.getTextureNode('depth');
        g.depth = renderer.reversedDepthBuffer === true ? keep(standardDepth(tsl, THREE, g.rawDepth, under)) : g.rawDepth;
        if (outs.normal) {
          const packed = scenePass.getTextureNode('normal');
          g.normal = sample((uv) => unpackRGBToNormal(packed.sample(uv)));
        }
        if (outs.diffuse) g.diffuse = scenePass.getTextureNode('diffuse');
        if (outs.velocity) g.velocity = scenePass.getTextureNode('velocity');
        if (outs.metalRough) g.metalRough = scenePass.getTextureNode('metalRough');
        g.scenePass = scenePass;
        node = g.color;
        if (p.meter) {
          const s = Number.isFinite(p.meter.spot) && p.meter.spot > 0 ? p.meter.spot : 1;
          const at = tsl.uv().sub(0.5).mul(s).add(0.5);
          const lum = tsl.log2(tsl.max(tsl.luminance(g.color.sample(at).rgb), tsl.float(1e-8)));
          g.meter = keep(tsl.rtt(vec4(lum, 0, 0, 1), METER_SIZE[0], METER_SIZE[1], { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }));
          p.meter.target = g.meter;
        }
        break;
      }
      case 'ssgi': {
        const gi = keep(lower(mods.ssgi.ssgi(node, g.depth, g.normal, p.camera ?? g.camera)));
        gi.sliceCount.value = p.slices ?? 2;
        gi.stepCount.value = p.steps ?? 8;
        if (p.radius != null) gi.radius.value = p.radius;
        if (p.gi != null) gi.giIntensity.value = p.gi;
        // (a row's thickness, the depth a sample is taken to stand behind what it hides; linear: by distance)
        if (p.thickness != null) gi.thickness.value = p.thickness;
        if (p.linearThickness != null) gi.useLinearThickness.value = Boolean(p.linearThickness);
        gi.useTemporalFiltering = Boolean(p.temporal);
        g.gi = gi;
        g.giBase = node;
        node = composeGI(node, { ao: gi.getAONode(), gi: gi.getGINode() });
        break;
      }
      case 'denoise': {
        if (!g.gi) break;
        // (the bounce denoised; the occlusion as the node drew it)
        const dn = keep(mods.denoise.denoise(g.gi.getGINode(), g.depth, g.normal, p.camera ?? g.camera));
        node = composeGI(g.giBase, { ao: g.gi.getAONode(), gi: dn });
        break;
      }
      case 'ao': {
        const ao = keep(mods.ao.ao(g.depth, g.normal, p.camera ?? g.camera));
        ao.resolutionScale = (p.resolutionScale ?? 0.5) * under;
        if (p.radius != null) ao.radius.value = p.radius;
        if (p.power != null) ao.distanceExponent.value = p.power;
        // (the record's HBAO: its power exponent is GTAO's pow(ao, scale), its attenuation the fall-off)
        if (p.scale != null) ao.scale.value = p.scale;
        if (p.falloff != null) ao.distanceFallOff.value = p.falloff;
        let occlusion = ao.getTextureNode();
        // (denoised where no TRAA follows, or where the chain asks: TRAA can't settle the noise on what moves in its vertices, grass in the wind)
        if (!kinds.has('traa') || p.denoise) {
          const dn = keep(mods.denoise.denoise(occlusion, g.depth, g.normal, p.camera ?? g.camera));
          if (p.blur != null) dn.radius.value = p.blur;
          occlusion = dn;
        }
        if (p.multiBounce !== false && (g.diffuse || p.albedo)) {
          const alb = g.diffuse ? g.diffuse.rgb : vec3(...p.albedo);
          node = vec4(node.rgb.mul(aoMultiBounceNode(occlusion.r, alb)), node.a);
        } else {
          node = vec4(node.rgb.mul(occlusion.r), node.a);
        }
        break;
      }
      case 'ssr': {
        // (SSRNode samples its colour as a texture; what comes before it is a composite)
        // (the cut, lane N3: a pixel at or over roughnessCutoff reads as a
        // non-metal, which SSRNode skips; its reflection stays the material's)
        const metal = p.roughnessCutoff != null ? g.metalRough.r.mul(tsl.step(g.metalRough.g, tsl.float(p.roughnessCutoff - 1e-4))) : g.metalRough.r;
        const s = keep(mods.ssr.ssr(toTexture(node), g.depth, g.normal, { metalnessNode: metal, roughnessNode: g.metalRough.g, camera: p.camera ?? g.camera }));
        s.resolutionScale = (p.resolutionScale ?? 0.5) * under;
        if (p.maxDistance != null) s.maxDistance.value = p.maxDistance;
        if (p.thickness != null) s.thickness.value = p.thickness;
        // (SSRNode's alpha is the hit's ray length, not a weight: its rgb is
        // already scaled by fresnel, attenuation and `intensity`, and three's
        // example adds it; a blend over it painted every hit at full strength)
        node = vec4(node.rgb.add(s.rgb), node.a);
        break;
      }
      case 'volumes':
        node = p.volumetrics.pass(node, { depth: g.depth, camera: p.camera ?? g.camera });
        break;
      case 'fog': {
        const f = fogVolume(node, { depth: g.depth, camera: p.camera ?? g.camera, p, tsl, THREE });
        for (const n of f.nodes) keep(n);
        node = f.node;
        break;
      }
      case 'bloom': {
        const b = keep(mods.bloom.bloom(node, p.strength ?? BLOOM.strength, p.radius ?? BLOOM.radius, p.threshold ?? BLOOM.threshold));
        // (set before the node is first drawn: its composite reads them then)
        // (the record's five Gaussians are the game's own, as recorded; any
        // other bloom is drawn the house's way, lib/three/bloomNode)
        if (p.tints) p.tints.forEach((t, i) => b.bloomTintColors[i]?.set(...t));
        else houseGlow(tsl, b, p);
        if (under < 1) b.setResolutionScale(b.getResolutionScale() * under);
        g.bloom = b;
        node = node.add(b);
        break;
      }
      case 'godrays': {
        const gr = keep(mods.godrays.godrays(g.depth, p.camera ?? g.camera, p.light));
        if (p.density != null) gr.density.value = p.density;
        if (p.maxDensity != null) gr.maxDensity.value = p.maxDensity;
        // (the level's march and buffer: post.js's AMOUNT; GodraysNode's own where a chain names none)
        if (p.steps != null) gr.raymarchSteps.value = p.steps;
        if (p.resolutionScale != null) gr.resolutionScale = p.resolutionScale;
        gr.resolutionScale *= under;
        // (the haze is the lit share of the air along the view, 0…maxDensity,
        // wherever one looks: added faintly in the sun's colour, not mixed)
        const haze = gr.getTextureNode().r;
        node = node.add(vec4(vec3(...(p.color ?? [1, 1, 1])).mul(haze).mul(p.strength ?? 0.2), 0));
        break;
      }
      case 'lensflare': {
        if (!g.bloom) break;
        const flare = keep(lower(mods.lensflare.lensflare(g.bloom, { threshold: p.threshold, ghostSamples: p.ghostSamples, ghostSpacing: p.ghostSpacing })));
        let ghosts = keep(mods.lensflare.gaussianBlur(flare, null, 8));
        if (p.flare) ghosts = ghosts.mul(flareAlpha(tsl, THREE, p, g.depth, p.camera ?? g.camera));
        node = node.add(ghosts);
        break;
      }
      case 'dof': {
        const viewZ = g.scenePass.getViewZNode();
        node = keep(mods.dof.dof(toTexture(node), viewZ, tsl.uniform(p.focusDistance), tsl.uniform(p.range), tsl.uniform(p.bokehScale)));
        break;
      }
      case 'motionBlur': {
        const vel = cameraVelocity(tsl, THREE, g.depth, p.camera ?? g.camera).mul(p.scale ?? 1);
        node = mods.motionBlur.motionBlur(toTexture(node), vel, tsl.int(p.samples ?? 16));
        break;
      }
      case 'grade':
        if (shown || typeof p.node !== 'function') break;
        node = p.node(toTexture(node));
        shown = true;
        pipeline.outputColorTransform = false;
        break;
      case 'tonemap':
        // (linear, neutral, agx, agx-punchy — all output linear 0..1; display() handles sRGB encode once)
        if (shown || !['linear', 'neutral', 'agx', 'agx-punchy'].includes(p.method)) break;
        if (p.method === 'agx' || p.method === 'agx-punchy') {
          node = agxToneMapNode(tsl, node, { exposure: tsl.toneMappingExposure, punchy: p.method === 'agx-punchy' });
        } else {
          node = vec4(tsl.clamp(p.method === 'neutral' ? tsl.neutralToneMapping(node.rgb, tsl.toneMappingExposure) : node.rgb.mul(tsl.toneMappingExposure), 0, 1), node.a);
        }
        toned = true;
        pipeline.outputColorTransform = false;
        break;
      case 'lut': {
        if (!p.texture) break;
        // After the record's tone map, the game's own order (read from its
        // tonemap composite shader, the owner's bf2-re study, findings 02):
        // the clamped picture is gamma-2.2 encoded, the grading LUT is read
        // with that encoded value, and what the LUT gives is the display
        // value itself, encoded no further. Read with the linear value and
        // encoded after, as before, Hoth's LUT (black below 0.13, white from
        // 0.875) crushed every shadow and mid-tone to black: the navy field.
        // (and a second LUT, `inside` { texture, weight: a uniform }, read with the same value and mixed by
        // its weight: the game's colour-cube builder weighs one cube a VE, findings 02's g_weights; a mix
        // of the two reads is the read of the mixed cube)
        const graded2 = (input, out) => (p.inside?.texture && p.inside.weight ? tsl.mix(out, mods.lut.lut3D(input, texture3D(p.inside.texture), p.inside.texture.image.width, tsl.float(1)), p.inside.weight) : out);
        if (toned) {
          const encoded = vec4(tsl.pow(tsl.max(node.rgb, 0), 1 / 2.2), node.a);
          node = keep(graded2(encoded, mods.lut.lut3D(encoded, texture3D(p.texture), p.texture.image.width, tsl.float(p.intensity ?? 1))));
          graded = true;
        } else {
          const input = display(node);
          node = keep(graded2(input, mods.lut.lut3D(input, texture3D(p.texture), p.texture.image.width, tsl.float(p.intensity ?? 1))));
        }
        break;
      }
      case 'traa':
        node = keep(mods.traa.traa(node, g.rawDepth, g.velocity, p.camera ?? g.camera));
        break;
      case 'smaa':
        node = keep(lower(mods.smaa.smaa(display(node))));
        break;
      case 'upscale': {
        if (!(p.scale < 1)) break;
        // (FSR1 on what came before, the picture as shown when SMAA took
        // it; TAAU on the scene's depth and velocity, before the output
        // transform unless a LUT came first, as TRAA)
        const src = toTexture(node);
        if (p.upscaler === 'taau') node = keep(mods.taau.taau(src, g.rawDepth, g.velocity, p.camera ?? g.camera));
        else node = keep(mods.fsr1.fsr1(src, tsl.float(p.sharpness ?? 0.2)));
        break;
      }
      case 'sharpen':
        node = keep(mods.sharpen.sharpen(node, tsl.uniform(p.sharpness ?? 2)));
        break;
      case 'output':
        // (the output transform is the pipeline's own)
        break;
      case 'shader':
        throw new Error('a shader pass needs the webgl backend');
      default:
        throw new Error(`unknown pass ${p.kind}`);
    }
  }
  // (tone-mapped in the chain and not yet shown: the encoding is the chain's
  // last step; graded through the LUT, the picture is the display's already)
  if (toned && !graded) node = display(node);
  else if (graded) shown = true;
  // (the meter read into the picture at no weight, so its target is drawn every frame)
  if (g.meter) node = node.add(vec4(g.meter.sample(vec2(0.5, 0.5)).r.mul(0), 0, 0, 0));
  pipeline.outputNode = node;
  return {
    pipeline,
    nodes,
    // (what a world's own controls reach: the scene pass, and the bloom's strength)
    parts: { scenePass: g.scenePass ?? null, bloom: g.bloom ?? null },
    dispose() {
      for (const n of nodes) n.dispose?.();
      pipeline.dispose?.();
    },
  };
}
