// The skin of a batch of figures, on the classic renderer (lane FL6): a
// built-in material's vertex shader skinned from a palette texture (its
// positions, its normals and, where it has them, its tangents, as three's own
// skinning turns them), a row
// a figure (its instance), three texels a bone (./pose.js's rows), as
// lib/three/crowd.js's crowdShader skins its baked clips. The instance's own
// matrix (three's instancing) then places it. Its TSL twin, skinNodes.js,
// comes with the first world on the node renderer.
//
// skinShader(shader) → shader: its vertexShader skinned (positions and
//   normals), with `uFigBones` its sampler; the caller sets
//   shader.uniforms.uFigBones
// withSkin(material, palette) → material: patched in place through
//   onBeforeCompile (its program cached apart from the plain one's)

export const VERT_PARS = /* glsl */ `
uniform highp sampler2D uFigBones;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
mat4 figBone(float bone) {
  ivec2 at = ivec2(int(bone) * 3, gl_InstanceID);
  vec4 a = texelFetch(uFigBones, at, 0);
  vec4 b = texelFetch(uFigBones, at + ivec2(1, 0), 0);
  vec4 c = texelFetch(uFigBones, at + ivec2(2, 0), 0);
  return mat4(vec4(a.x, b.x, c.x, 0.0), vec4(a.y, b.y, c.y, 0.0), vec4(a.z, b.z, c.z, 0.0), vec4(a.w, b.w, c.w, 1.0));
}
mat4 figSkin() {
  return skinWeight.x * figBone(skinIndex.x) + skinWeight.y * figBone(skinIndex.y) + skinWeight.z * figBone(skinIndex.z) + skinWeight.w * figBone(skinIndex.w);
}
`;

export function skinShader(shader) {
  const v = shader.vertexShader;
  for (const chunk of ['#include <common>', 'void main() {', '#include <skinning_vertex>']) {
    if (!v.includes(chunk)) throw new Error(`gpuFigures skin: no ${chunk} to skin at`);
  }
  // (the skin's matrix made once, at the top of main: a depth material reads
  // the normal only inside an #ifdef, so it can't be made where the normal is;
  // and the skin laid where three's own is, after the morphs: a hand's grip
  // curled by a morph target, lib/three/grip.js, is skinned with the hand)
  shader.vertexShader = v
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('void main() {', 'void main() {\n  mat4 figM = figSkin();')
    .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nobjectNormal = (figM * vec4(objectNormal, 0.0)).xyz;\n#ifdef USE_TANGENT\nobjectTangent = (figM * vec4(objectTangent, 0.0)).xyz;\n#endif')
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed = (figM * vec4(transformed, 1.0)).xyz;');
  return shader;
}

export function withSkin(material, palette) {
  const had = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    had?.call(material, shader, renderer);
    shader.uniforms.uFigBones = palette.uniform;
    skinShader(shader);
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `gpuFigures|${key ? key() : ''}`;
  material.needsUpdate = true;
  return material;
}
// (its shadows: the batch makes a depth and a distance material, skinned the same)
withSkin.depth = true;
