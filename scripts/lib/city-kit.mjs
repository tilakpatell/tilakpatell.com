// The street kit's models for a picture of the city (scripts/city-shot.mjs --kit): read from
// public/astra/city/kit/ in Node, each flattened to one mesh a material (its nodes' matrices applied), and
// drawn in the page by `drawKit` (its source is put in the page as a script) into the G-buffer, the glass
// and the sun's view that src/astra/city/heroes.js describes.
/* global createImageBitmap */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// `{ manifest, files }`: the manifest says, model by model, each material's maps and factors and where its
// mesh is; `files` maps each URL under http://kit.local/ to its bytes.
export async function loadKit(dir, ids) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const manifest = {}, files = new Map();
  for (const id of ids) {
    const doc = await io.read(`${dir}/${id}.glb`), root = doc.getRoot(), textures = new Map(), groups = new Map();
    const tex = (t) => {
      if (!t) return -1;
      if (!textures.has(t)) { const n = textures.size, url = `http://kit.local/${id}/t${n}`; files.set(url, Buffer.from(t.getImage())); textures.set(t, { url, mime: t.getMimeType() }); }
      return [...textures.keys()].indexOf(t);
    };
    const walk = (node, parent) => {
      const m = mul(parent, node.getMatrix()), mesh = node.getMesh();
      if (mesh) for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) continue;
        const mat = prim.getMaterial(), pos = prim.getAttribute('POSITION'), nrm = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), ix = prim.getIndices();
        if (!groups.has(mat)) groups.set(mat, { pos: [], nrm: [], uv: [], idx: [] });
        const gr = groups.get(mat), base = gr.pos.length / 3, v = [0, 0, 0], w = [0, 0, 0], u = [0, 0];
        for (let i = 0; i < pos.getCount(); i++) {
          pos.getElement(i, v);
          gr.pos.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
          if (nrm) { nrm.getElement(i, w); const x = m[0] * w[0] + m[4] * w[1] + m[8] * w[2], y = m[1] * w[0] + m[5] * w[1] + m[9] * w[2], z = m[2] * w[0] + m[6] * w[1] + m[10] * w[2], l = Math.hypot(x, y, z) || 1; gr.nrm.push(x / l, y / l, z / l); } else gr.nrm.push(0, 0, 0);
          if (uv) { uv.getElement(i, u); gr.uv.push(u[0], u[1]); } else gr.uv.push(0, 0);
        }
        const count = ix ? ix.getCount() : pos.getCount();
        for (let i = 0; i < count; i++) gr.idx.push(base + (ix ? ix.getScalar(i) : i));
        // A mesh with no normals gets its faces' own.
        if (!nrm) for (let i = 0; i < count; i += 3) {
          const a = gr.idx[gr.idx.length - count + i], b = gr.idx[gr.idx.length - count + i + 1], c = gr.idx[gr.idx.length - count + i + 2], P = (k, j) => gr.pos[k * 3 + j];
          const e1 = [0, 1, 2].map((j) => P(b, j) - P(a, j)), e2 = [0, 1, 2].map((j) => P(c, j) - P(a, j)), f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          for (const k of [a, b, c]) for (let j = 0; j < 3; j++) gr.nrm[k * 3 + j] += f[j];
        }
      }
      for (const c of node.listChildren()) walk(c, m);
    };
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    for (const n of scene.listChildren()) walk(n, ID);
    const materials = [];
    let k = 0;
    for (const [mat, gr] of groups) {
      if (!gr.idx.length) continue;
      const pos = new Float32Array(gr.pos), nrm = new Float32Array(gr.nrm), uv = new Float32Array(gr.uv), idx = new Uint32Array(gr.idx);
      const url = `http://kit.local/${id}/m${k++}`;
      files.set(url, Buffer.concat([pos, nrm, uv, idx].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
      const transmission = mat?.getExtension('KHR_materials_transmission')?.getTransmissionFactor() ?? 0, strength = mat?.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength() ?? 1;
      const blend = (mat?.getAlphaMode() ?? 'OPAQUE') === 'BLEND' || transmission > 0;
      const baseF = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
      materials.push({
        url, vertices: pos.length / 3, indices: idx.length,
        base: tex(mat?.getBaseColorTexture()), mr: tex(mat?.getMetallicRoughnessTexture()), normal: tex(mat?.getNormalTexture()), ao: tex(mat?.getOcclusionTexture()), emit: tex(mat?.getEmissiveTexture()),
        baseF: transmission > 0 ? [baseF[0], baseF[1], baseF[2], Math.min(baseF[3], 1 - transmission)] : baseF,
        mrF: [mat?.getMetallicFactor() ?? 0, mat?.getRoughnessFactor() ?? 1, mat?.getNormalScale() ?? 1, mat?.getOcclusionStrength() ?? 1],
        emitF: (mat?.getEmissiveFactor() ?? [0, 0, 0]).map((x) => x * strength),
        cut: (mat?.getAlphaMode() ?? 'OPAQUE') === 'MASK' ? mat.getAlphaCutoff() : 0, glass: blend,
      });
    }
    manifest[id] = { textures: [...textures.values()], materials };
  }
  return { manifest, files };
}

// In the page: the kit drawn for one frame. `shaders`: heroes.js's sources; `kit`: the manifest; `heroes`:
// kit.js's; `cam`: heroCamera's; `sun`: heroSun's matrix; `size`: the march's [width, height]; `texMax`: the
// largest side a map is decoded at (0: its own). Returns the seven textures the march reads, unbound.
export async function drawKit(gl, { shaders, kit, heroes, cam, eye, sun, size: [W, H], sunSize = 4096, texMax = 0 }) {
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const program = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNrm'); gl.bindAttribLocation(p, 2, 'aUv'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const pG = program(shaders.vert, shaders.frag), pGlass = program(shaders.vert, shaders.glass), pSun = program(shaders.sunVert, shaders.sunFrag);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const UPLOAD = 15;
  const plain = (rgba) => { gl.activeTexture(gl.TEXTURE0 + UPLOAD); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); return t; };
  const white = plain([255, 255, 255, 255]);
  // Every map decoded once; colour maps are sRGB.
  const models = {};
  for (const [id, m] of Object.entries(kit)) {
    const srgb = new Set(m.materials.flatMap((x) => [x.base, x.emit]).filter((i) => i >= 0));
    const textures = await Promise.all(m.textures.map(async (t, i) => {
      const blob = await (await fetch(t.url)).blob();
      let img = await createImageBitmap(blob);
      if (texMax && Math.max(img.width, img.height) > texMax) { const s = texMax / Math.max(img.width, img.height); img = await createImageBitmap(blob, { resizeWidth: Math.round(img.width * s), resizeHeight: Math.round(img.height * s), resizeQuality: 'high' }); }
      gl.activeTexture(gl.TEXTURE0 + UPLOAD);
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb.has(i) ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      img.close();
      return tx;
    }));
    const materials = await Promise.all(m.materials.map(async (x) => {
      const buf = await (await fetch(x.url)).arrayBuffer(), n = x.vertices;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const attr = (loc, data, k) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, k, gl.FLOAT, false, 0, 0); };
      attr(0, new Float32Array(buf, 0, n * 3), 3); attr(1, new Float32Array(buf, n * 12, n * 3), 3); attr(2, new Float32Array(buf, n * 24, n * 2), 2);
      const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(buf, n * 32, x.indices), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { ...x, vao, maps: [x.base, x.mr, x.normal, x.ao, x.emit].map((i) => (i >= 0 ? textures[i] : white)) };
    }));
    models[id] = materials;
  }
  // The targets.
  const target = (w, h, format) => { gl.activeTexture(gl.TEXTURE0 + UPLOAD); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; };
  const fbo = (textures, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('kit target incomplete'); return f; };
  const depthOf = (w, h) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h); return r; };
  const g = [gl.RGBA16F, gl.RGBA16F, gl.RGBA32F, gl.RGBA16F].map((f) => target(W, H, f)), glass = [gl.RGBA32F, gl.RGBA16F].map((f) => target(W, H, f)), sunT = target(sunSize, sunSize, gl.R32F);
  const depth = depthOf(W, H), gF = fbo(g, depth), glassF = fbo(glass, depth), sunF = fbo([sunT], depthOf(sunSize, sunSize));
  const loc = (p, n) => gl.getUniformLocation(p, n);
  const bindMaps = (p, x) => { ['uBase', 'uMR', 'uNormal', 'uAO', 'uEmit'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + 10 + i); gl.bindTexture(gl.TEXTURE_2D, x.maps[i]); gl.uniform1i(loc(p, n), 10 + i); }); };
  const each = (glassToo, fn) => { for (const h of heroes) for (const x of models[h.model] ?? []) if (x.glass === glassToo) fn(h, x); };
  gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  // From the sun: the nearest surface to it, as depth.
  gl.bindFramebuffer(gl.FRAMEBUFFER, sunF); gl.viewport(0, 0, sunSize, sunSize);
  gl.clearBufferfv(gl.COLOR, 0, [1, 1, 1, 1]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
  gl.useProgram(pSun); gl.uniformMatrix4fv(loc(pSun, 'uSun'), false, sun);
  each(false, (h, x) => { gl.uniformMatrix4fv(loc(pSun, 'uModel'), false, h.matrix); gl.activeTexture(gl.TEXTURE0 + 10); gl.bindTexture(gl.TEXTURE_2D, x.maps[0]); gl.uniform1i(loc(pSun, 'uBase'), 10); gl.uniform4fv(loc(pSun, 'uBaseF'), x.baseF); gl.uniform1f(loc(pSun, 'uCut'), x.cut); gl.bindVertexArray(x.vao); gl.drawElements(gl.TRIANGLES, x.indices, gl.UNSIGNED_INT, 0); });
  // The G-buffer, then the glass in front of it.
  const surfaces = (p, f, glassToo) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, W, H); gl.useProgram(p);
    gl.uniformMatrix4fv(loc(p, 'uView'), false, cam.view); gl.uniformMatrix4fv(loc(p, 'uProj'), false, cam.proj); gl.uniform3fv(loc(p, 'uEye'), eye); gl.uniform1f(loc(p, 'uFar'), cam.far);
    each(glassToo, (h, x) => {
      gl.uniformMatrix4fv(loc(p, 'uModel'), false, h.matrix); gl.uniform1f(loc(p, 'uK'), h.district);
      bindMaps(p, x);
      gl.uniform4fv(loc(p, 'uBaseF'), x.baseF); gl.uniform4fv(loc(p, 'uMRF'), x.mrF); gl.uniform3fv(loc(p, 'uEmitF'), x.emitF); gl.uniform1f(loc(p, 'uCut'), x.cut);
      gl.uniform4fv(loc(p, 'uHas'), [x.mr >= 0 ? 1 : 0, x.normal >= 0 ? 1 : 0, x.ao >= 0 ? 1 : 0, x.emit >= 0 ? 1 : 0]);
      gl.bindVertexArray(x.vao); gl.drawElements(gl.TRIANGLES, x.indices, gl.UNSIGNED_INT, 0);
    });
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, gF);
  for (let i = 0; i < 4; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
  gl.clearBufferfv(gl.DEPTH, 0, [1]);
  surfaces(pG, gF, false);
  gl.bindFramebuffer(gl.FRAMEBUFFER, glassF);
  for (let i = 0; i < 2; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
  surfaces(pGlass, glassF, true);
  gl.finish();
  gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return [...g, ...glass, sunT];
}
