// A city building's windows lit from inside. The generated buildings (lib/land/flight/cityModels.js) come with
// colour, normal, roughness and metalness and no emission, so their glass is dark at dusk, when a city is its
// windows. This adds the light where the model's own maps say glass is (dark and smooth), a window cell at a time:
// a share of cells lit by a hash of the cell and of the building's lot, most warm and a few cool, each at its own
// strength, in true HDR so the film chain's bloom takes it and nothing is added by hand. The cells are in the
// model's own metres (heroOf stands it 100 m tall), so a window is the same window from every ring and as the
// floating origin moves.
//
//   litWindows(material, { share, gain }) → the material, taught (before its first draw)

const VARY = 'varying vec3 vCityAt;\nvarying float vCitySeed;';
const HASH = 'float cityHash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }';

export function litWindows(material, { share = 0.46, gain = 5 } = {}) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    shader.uniforms.cityShare = { value: share };
    shader.uniforms.cityGain = { value: gain };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VARY}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vCityAt = position;
#ifdef USE_INSTANCING
  vCitySeed = fract( sin( dot( instanceMatrix[ 3 ].xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
#else
  vCitySeed = 0.0;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY}\nuniform float cityShare;\nuniform float cityGain;\n${HASH}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  // (glass by the model's own maps: dark in colour and smooth; soot is dark and rough, pale cladding is neither)
  float cityLuma = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  float cityGlass = ( 1.0 - smoothstep( 0.035, 0.11, cityLuma ) ) * ( 1.0 - smoothstep( 0.32, 0.58, roughnessFactor ) );
  // (a window cell: 1.6 m wide, 0.8 m a storey, at the model's 100 m)
  vec3 cityCell = floor( vCityAt / vec3( 1.6, 0.8, 1.6 ) ) + vCitySeed * 31.0;
  float cityLit = step( 1.0 - cityShare, cityHash( cityCell ) );
  vec3 cityTone = mix( vec3( 1.0, 0.63, 0.32 ), vec3( 0.72, 0.85, 1.0 ), step( 0.82, cityHash( cityCell.zyx + 3.1 ) ) );
  totalEmissiveRadiance += cityTone * cityGlass * cityLit * cityGain * ( 0.45 + cityHash( cityCell.yxz + 7.7 ) );
}`,
      );
  };
  const key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key ? key.call(material) : ''}|cityGlow`;
  material.needsUpdate = true;
  return material;
}
