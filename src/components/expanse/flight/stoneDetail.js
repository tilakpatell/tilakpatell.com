// Full-size rocks and landmarks keep their painted atlas. A second layer
// supplies surface grain in metres, including on very large models. Derive
// texture coordinates before the moving origin, in the instance's own axes,
// so the pattern follows a turning or floating island.
import { loadTexture } from '../../../lib/three/textures';

const coords = 'varying vec3 vStoneMetres, vStoneAxis;';
const vertex = /* glsl */ `
  vec3 rockScale = vec3(1.);
  vec3 rockOffset = vec3(0.);
  #ifdef USE_INSTANCING
    rockScale = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    rockOffset = fract(instanceMatrix[3].xyz * .03125) * 6.;
  #endif
  vStoneMetres = transformed * rockScale + rockOffset;
  vStoneAxis = objectNormal / max(rockScale,vec3(.00001));
`;

const layer = /* glsl */ `
{
  vec3 dx = dFdx(vStoneMetres), dy = dFdy(vStoneMetres);
  vec3 du = -dFdx(vViewPosition), dv = -dFdy(vViewPosition);
  float footprint = max(length(dx),length(dy));
  float strength = uStoneReady * (1.-smoothstep(.025,.26,footprint));
  if (strength > .001) {
    vec3 w = abs(normalize(vStoneAxis));
    w = w*w; w = max(w*w-.012,0.);
    w /= w.x+w.y+w.z;
    vec3 tint = vec3(0.);
    vec3 grad = vec3(0.);
    for (int i=0;i<3;i++) {
      if (w[i] < .001) continue;
      vec2 p = i==0 ? vStoneMetres.zy : i==1 ? vStoneMetres.xz : vStoneMetres.xy;
      vec2 gx = i==0 ? dx.zy : i==1 ? dx.xz : dx.xy;
      vec2 gy = i==0 ? dy.zy : i==1 ? dy.xz : dy.xy;
      tint += textureGrad(uStoneColour,p/6.,gx/6.,gy/6.).rgb * w[i];
      vec2 g = (textureGrad(uStoneNormal,p/6.,gx/6.,gy/6.).rg * 2.-1.) * w[i];
      grad += i==0 ? vec3(0.,g.yx) : i==1 ? vec3(g.x,0.,g.y) : vec3(g,0.);
    }
    vec3 mean = max(vec3(.08),textureLod(uStoneColour,vec2(.5),12.).rgb);
    vec3 grain = clamp(tint/mean,.48,1.56);
    diffuseColor.rgb *= mix(vec3(1.),grain*grain,.54*strength);
    // Project the scan slope onto the atlas normal in view space.
    vec3 r1 = cross(dv,normal), r2 = cross(normal,du);
    float determinantUV = dot(du,r1);
    vec3 slope = r1*dot(dx,grad)+r2*dot(dy,grad);
    normal = normalize(normal + .63*strength*slope*sign(determinantUV)/max(abs(determinantUV),.00000001));
  }
}
`;

// The scans use the ground's texture cache. Disposal invalidates a late
// response but never releases a texture still used by the landscape.
export function stoneDetail(material, { tier, touch, spec, load = loadTexture }) {
  if (!spec?.astra || !spec.round || touch || (tier !== 'high' && tier !== 'ultra')) return null;
  if (!material?.isMeshStandardMaterial && !material?.isMeshLambertMaterial) return null;
  if (load === loadTexture && typeof document === 'undefined') return null;
  const uniforms = { uStoneReady: { value: 0 }, uStoneColour: { value: null }, uStoneNormal: { value: null } };
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':stone-detail';
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + coords)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + vertex);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + coords + '\nuniform sampler2D uStoneColour, uStoneNormal; uniform float uStoneReady;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + layer);
  };
  let gone = false;
  function dispose() {
    gone = true;
    material.removeEventListener('dispose', dispose);
  }
  material.addEventListener('dispose', dispose);
  const ready = Promise.all(['strata','stratanormal'].map(name => load('/astra/' + name + '.webp', { color: false, wrap: true })))
    .then(([map, normal]) => {
      if (gone || !map || !normal) return;
      uniforms.uStoneColour.value = map;
      uniforms.uStoneNormal.value = normal;
      uniforms.uStoneReady.value = 1;
    }).catch(() => {}); // original atlas while offline
  return { ready, dispose };
}
