// Shared pure-TSL Jimenez/Karis Mip-Pyramid Bloom (ChainBloomNode) for WebGPU
// and WebGL 2 node renderers. Ports lib/three/bloomChain.js to pure TSL (+0 GLSL
// sites): 13-tap Jimenez downsample with Karis firefly suppression on mip 0,
// energy-conserving 9-tap tent upsample, normalized Frostbite mip weights and
// physical lens veil. Lives in src/astra/post/ so Tatooine and Universe share it.

import { HalfFloatType, LinearFilter, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Vector2 } from 'three/webgpu';
import * as tsl from 'three/tsl';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
let _rendererState;

const LUMA_R = 0.2126;
const LUMA_G = 0.7152;
const LUMA_B = 0.0722;

/** Number of mip levels so bloom angular reach stays invariant across resolutions. */
export function bloomLevels(height, { least = 3, most = 7 } = {}) {
  const n = Math.floor(Math.log2(Math.max(1, height))) - 1;
  return Math.min(most, Math.max(least, n));
}

/** Normalized Frostbite-style Gaussian mip weights summing strictly to 1.0. */
export function bloomWeights(n, sharpness = 0.5) {
  const count = Math.max(1, Math.floor(n));
  const base = Math.max(0.01, 1 - sharpness) * 2;
  const w = [];
  for (let i = 0; i < count; i++) {
    const a = 2 ** (i - count);
    const b = 2 ** (i + 1 - count);
    let s = 0;
    for (let k = 0; k < 10; k++) {
      const x = a + ((k + 0.5) / 10) * (b - a);
      s += base ** (20 * x) * (1 - x) ** 2;
    }
    w.push((s * (b - a)) / 10);
  }
  const sum = w.reduce((t, v) => t + v, 0) || 1;
  return w.map((v) => v / sum);
}

/** Karis 2013 inverse-luminance weight preventing sub-pixel star/bolt fireflies. */
export function karisWeight(r, g, b, boxWeight = 1) {
  const luma = Math.max(0, LUMA_R * r + LUMA_G * g + LUMA_B * b);
  return boxWeight / (1 + luma);
}

/** Soft-knee HDR threshold share plus energy-conserving lens veil fraction. */
export function softThresholdShare(luma, { threshold = 1.2, knee = 0.5, strength = 0.45, veil = 0.02 } = {}) {
  const l = Math.max(0, luma);
  const k = Math.max(knee, 1e-4);
  const soft = Math.max(0, Math.min(2 * k, l - threshold + k));
  const quad = (soft * soft) / (4 * k);
  const over = Math.max(quad, l - threshold) / Math.max(l, 1e-4);
  return veil + strength * over;
}

const makeMipTarget = (name) => {
  const rt = new RenderTarget(1, 1, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
  });
  rt.texture.name = name;
  return rt;
};

// Clamp NaN/Inf to 0 and cap extreme HDR spikes to 64 before pyramid filtering
function finiteRgb(c) {
  const { clamp, select, vec3 } = tsl;
  const ok = c.x.equal(c.x).and(c.y.equal(c.y)).and(c.z.equal(c.z));
  return clamp(select(ok, c, vec3(0, 0, 0)), 0, 64);
}

// 13-tap Jimenez SIGGRAPH 2014 overlapping 5-box filter
function jimenezFiveBoxes(sampleAt, stepNode) {
  const { uv, vec2 } = tsl;
  const baseUv = uv();
  const tap = (ox, oy) => finiteRgb(sampleAt(baseUv.add(vec2(ox, oy).mul(stepNode))).rgb);
  const A = tap(-2, 2);
  const B = tap(0, 2);
  const C = tap(2, 2);
  const D = tap(-1, 1);
  const E = tap(1, 1);
  const F = tap(-2, 0);
  const G = tap(0, 0);
  const H = tap(2, 0);
  const I = tap(-1, -1);
  const J = tap(1, -1);
  const K = tap(-2, -2);
  const L = tap(0, -2);
  const M = tap(2, -2);
  return [
    D.add(E).add(I).add(J).mul(0.25),
    A.add(B).add(F).add(G).mul(0.25),
    B.add(C).add(G).add(H).mul(0.25),
    F.add(G).add(K).add(L).mul(0.25),
    G.add(H).add(L).add(M).mul(0.25),
  ];
}

// 9-tap energy-conserving 3x3 tent upsample filter
function tentUpsample(texNode, stepNode) {
  const { uv, vec2 } = tsl;
  const baseUv = uv();
  const t = (ox, oy) => texNode.sample(baseUv.add(vec2(ox, oy).mul(stepNode))).rgb;
  return t(-1, -1)
    .add(t(0, -1).mul(2))
    .add(t(1, -1))
    .add(t(-1, 0).mul(2))
    .add(t(0, 0).mul(4))
    .add(t(1, 0).mul(2))
    .add(t(-1, 1))
    .add(t(0, 1).mul(2))
    .add(t(1, 1))
    .mul(1 / 16);
}

/**
 * Pure-TSL Jimenez/Karis mip-pyramid bloom node.
 * Usage: `const glow = chainBloom(sceneColorNode, { threshold: 1.2, strength: 0.45, veil: 0.02 });`
 * Composite via `sceneColorNode.add(glow)` BEFORE AgX tonemapping.
 * (A Node, as three's own BloomNode is from r187: TempNode is deprecated there and warns at construction; Node
 * now caches a node used more than once itself, which was all TempNode added.)
 */
export class ChainBloomNode extends Node {
  static get type() {
    return 'ChainBloomNode';
  }

  constructor(inputNode, {
    threshold = 1.2,
    knee = 0.5,
    strength = 0.45,
    veil = 0.02,
    sharpness = 0.5,
    levels = 6,
  } = {}) {
    super('vec4');
    const { uniform, passTexture } = tsl;

    this.inputNode = inputNode;
    this.threshold = threshold?.isNode ? threshold : uniform(threshold);
    this.knee = knee?.isNode ? knee : uniform(knee);
    this.strength = strength?.isNode ? strength : uniform(strength);
    this.veil = veil?.isNode ? veil : uniform(veil);
    this.scale = uniform(1);
    this._sharpness = sharpness;
    this._nMips = Math.max(3, Math.min(7, Math.floor(levels)));
    this._weights = bloomWeights(this._nMips, sharpness);

    this._downs = [];
    this._ups = [];
    for (let i = 0; i < this._nMips; i++) {
      this._downs.push(makeMipTarget(`ChainBloom.down${i}`));
      if (i < this._nMips - 1) this._ups.push(makeMipTarget(`ChainBloom.up${i}`));
    }

    this._firstStep = uniform(new Vector2(1 / 512, 1 / 512));
    this._downStep = uniform(new Vector2(1 / 256, 1 / 256));
    this._upStep = uniform(new Vector2(1 / 256, 1 / 256));
    this._upWeight = uniform(1);
    this._levelWeight = uniform(1);

    this._downTexNode = tsl.texture(this._downs[0].texture);
    this._upSrcNode = tsl.texture(this._downs[this._nMips - 1].texture);
    this._upLevelNode = tsl.texture(this._downs[0].texture);

    this._firstMaterial = null;
    this._downMaterial = null;
    this._upMaterial = null;

    this._textureOutput = passTexture(this, this._ups[0].texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  get sharpness() {
    return this._sharpness;
  }

  set sharpness(v) {
    this._sharpness = Math.max(0, Math.min(1, v));
    this._weights = bloomWeights(this._nMips, this._sharpness);
  }

  get radius() {
    return 1 - this._sharpness;
  }

  set radius(v) {
    this.sharpness = 1 - v;
  }

  getTextureNode() {
    return this._textureOutput;
  }

  setSize(width, height) {
    let w = Math.max(1, Math.round(width * 0.5));
    let h = Math.max(1, Math.round(height * 0.5));
    for (let i = 0; i < this._nMips; i++) {
      this._downs[i].setSize(w, h);
      if (i < this._nMips - 1) this._ups[i].setSize(w, h);
      w = Math.max(1, Math.ceil(w * 0.5));
      h = Math.max(1, Math.ceil(h * 0.5));
    }
  }

  setup(builder) {
    const { Fn, clamp, context, dot, max, vec3, vec4 } = tsl;
    const sharedContext = context(builder.getSharedContext());
    const luma = (c) => dot(c, vec3(LUMA_R, LUMA_G, LUMA_B));

    // Pass 0: Jimenez 13-tap + Soft-Knee Threshold + Physical Veil + Karis Average
    this._firstMaterial = this._firstMaterial || new NodeMaterial();
    this._firstMaterial.contextNode = sharedContext;
    this._firstMaterial.name = 'ChainBloom_firstKaris';
    this._firstMaterial.fragmentNode = Fn(() => {
      const sampleInput = (sampleUv) => (typeof this.inputNode.sample === 'function' ? this.inputNode.sample(sampleUv) : this.inputNode);
      const boxes = jimenezFiveBoxes(sampleInput, this._firstStep);
      const glows = (c) => {
        const l = luma(c);
        const k = max(this.knee, 1e-4);
        const soft = clamp(l.sub(this.threshold).add(k), 0, k.mul(2));
        const quad = soft.mul(soft).div(k.mul(4));
        const over = max(quad, l.sub(this.threshold)).div(max(l, 1e-4));
        return c.mul(this.veil.add(this.strength.mul(over)).mul(this.scale));
      };
      const weights = [0.5, 0.125, 0.125, 0.125, 0.125];
      let sumColor = vec3(0, 0, 0);
      let sumWeight = tsl.float(0);
      for (let i = 0; i < 5; i++) {
        const g = glows(boxes[i]);
        const kw = tsl.float(weights[i]).div(tsl.float(1).add(luma(g)));
        sumColor = sumColor.add(g.mul(kw));
        sumWeight = sumWeight.add(kw);
      }
      return vec4(sumColor.div(max(sumWeight, 1e-5)), 1);
    })();
    this._firstMaterial.needsUpdate = true;

    // Passes 1..N-1: Jimenez 13-tap Downsample
    this._downMaterial = this._downMaterial || new NodeMaterial();
    this._downMaterial.name = 'ChainBloom_down';
    this._downMaterial.fragmentNode = Fn(() => {
      const [b0, b1, b2, b3, b4] = jimenezFiveBoxes((sampleUv) => this._downTexNode.sample(sampleUv), this._downStep);
      const out = b0.mul(0.5).add(b1.add(b2).add(b3).add(b4).mul(0.125));
      return vec4(out, 1);
    })();
    this._downMaterial.needsUpdate = true;

    // Upsample pyramid: 9-tap tent + weighted level combine
    this._upMaterial = this._upMaterial || new NodeMaterial();
    this._upMaterial.name = 'ChainBloom_up';
    this._upMaterial.fragmentNode = Fn(() => {
      const up = tentUpsample(this._upSrcNode, this._upStep).mul(this._upWeight);
      const curr = this._upLevelNode.sample(tsl.uv()).rgb.mul(this._levelWeight);
      return vec4(up.add(curr), 1);
    })();
    this._upMaterial.needsUpdate = true;

    return this._textureOutput;
  }

  updateBefore(frame) {
    const { renderer } = frame;
    _rendererState = RendererUtils.resetRendererState(renderer, _rendererState);

    const size = renderer.getDrawingBufferSize(_size);
    this.setSize(size.width, size.height);

    // 1. Mip 0: Karis firefly-guarded bright+veil downsample
    this._firstStep.value.set(0.5 / this._downs[0].width, 0.5 / this._downs[0].height);
    _quadMesh.material = this._firstMaterial;
    _quadMesh.name = 'ChainBloom [ Karis Down 0 ]';
    renderer.setRenderTarget(this._downs[0]);
    _quadMesh.render(renderer);

    // 2. Mips 1..N-1: Jimenez 13-tap downsample chain
    _quadMesh.material = this._downMaterial;
    for (let i = 1; i < this._nMips; i++) {
      this._downTexNode.value = this._downs[i - 1].texture;
      this._downStep.value.set(0.5 / this._downs[i].width, 0.5 / this._downs[i].height);
      _quadMesh.name = `ChainBloom [ Down ${i} ]`;
      renderer.setRenderTarget(this._downs[i]);
      _quadMesh.render(renderer);
    }

    // 3. Energy-conserving 9-tap tent upsample back to mip 0
    _quadMesh.material = this._upMaterial;
    for (let i = this._nMips - 2; i >= 0; i--) {
      const from = i === this._nMips - 2 ? this._downs[this._nMips - 1] : this._ups[i + 1];
      this._upSrcNode.value = from.texture;
      this._upLevelNode.value = this._downs[i].texture;
      this._upStep.value.set(1 / from.width, 1 / from.height);
      this._upWeight.value = i === this._nMips - 2 ? this._weights[this._nMips - 1] : 1;
      this._levelWeight.value = this._weights[i];
      _quadMesh.name = `ChainBloom [ Up ${i} ]`;
      renderer.setRenderTarget(this._ups[i]);
      _quadMesh.render(renderer);
    }

    RendererUtils.restoreRendererState(renderer, _rendererState);
  }

  dispose() {
    for (const rt of this._downs) rt.dispose();
    for (const rt of this._ups) rt.dispose();
    this._firstMaterial?.dispose();
    this._downMaterial?.dispose();
    this._upMaterial?.dispose();
    super.dispose();
  }
}

export const chainBloom = (node, opts) => tsl.nodeObject(new ChainBloomNode(tsl.nodeObject(node), opts));
