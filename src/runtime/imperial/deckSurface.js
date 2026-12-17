// What a deck's metal is made of, close up: every painted, bare, rubber and
// plate surface of the walked rooms takes the room's scanned metal
// (public/models/imperial/interior/, CC0 scans) as relief, as a roughness
// that varies, and as wear where boots, carts and hands go. The rooms are
// built of plain boxes with no texture coordinates, so the scan is laid in
// the room's own metres on each face's plane, the same on every level: a
// lower level reads the smaller scan the tour already fetches for it.
//
//   SURFACES: { [kind]: { relief, grain, rough, tone, kick, hand } }   (pure)
//     relief: how deep the scan's height stands in the normal; grain: the
//     scan's repeats a metre; rough: how far it moves the roughness; tone: how
//     far the paint's colour drifts sheet to sheet; kick: the scuffing at a
//     boot's height over each floor; hand: the polish at a hand's height
//   surfaceOf(kind) → its row (the painted row for a kind not listed)
//   dress(material, kind, { scan, floors, shade, channel }) → material
//     patches a MeshStandardMaterial (instanced or not). `floors`: the heights
//     of the room's walked floors (up to two); `shade`: a room's own GLSL run
//     on `outgoingLight` before it is written, with `deckWorld` (the point, in
//     the room's metres) in scope, for the contact shading it knows by plan;
//     `channel`: which of the scan's channels is its height ('r' unless said).
//   dressed(material) → kind | null   what a material was dressed as (the checks read it)

export const SURFACES = Object.freeze({
  painted: Object.freeze({ relief: 0.55, grain: 0.41, rough: 0.7, tone: 0.1, kick: 0.5, hand: 0.35 }),
  bare: Object.freeze({ relief: 0.8, grain: 0.53, rough: 0.9, tone: 0.06, kick: 0.3, hand: 0.6 }),
  dark: Object.freeze({ relief: 0.45, grain: 0.47, rough: 0.6, tone: 0.14, kick: 0.6, hand: 0.45 }),
  rubber: Object.freeze({ relief: 1.1, grain: 1.9, rough: 0.25, tone: 0.05, kick: 0.2, hand: 0.5 }),
});
export const surfaceOf = (kind) => SURFACES[kind] ?? SURFACES.painted;

const head = (channel) => `
varying vec3 deckWorld;
uniform sampler2D deckScan;
uniform vec4 deckKind;   // relief, grain, rough, tone
uniform vec4 deckWear;   // kick, hand, floor a, floor b
float deckHeight(vec2 uv) {
  return texture2D(deckScan, uv).${channel};
}
`;

export function dress(material, kind, { scan, floors = [0], shade = '', channel = 'r' } = {}) {
  const row = surfaceOf(kind);
  material.userData.deckSurface = kind;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.deckScan = { value: scan };
    shader.uniforms.deckKind = { value: [row.relief, row.grain, row.rough, row.tone] };
    shader.uniforms.deckWear = { value: [row.kick, row.hand, floors[0] ?? 0, floors[1] ?? floors[0] ?? 0] };
    shader.vertexShader = 'varying vec3 deckWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vec4 deckAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        deckAt = instanceMatrix * deckAt;
      #endif
      deckWorld = (modelMatrix * deckAt).xyz;
    `);
    shader.fragmentShader = head(channel) + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        // the face's own plane: the scan is laid in metres on it
        vec3 deckFace = normalize(cross(dFdx(deckWorld), dFdy(deckWorld)));
        vec3 deckAbs = abs(deckFace);
        vec3 deckU = deckAbs.x > 0.5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
        vec3 deckV = deckAbs.y > 0.5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
        vec2 deckUv = vec2(dot(deckWorld, deckU), dot(deckWorld, deckV)) * deckKind.y;
        // (four reads of the scan a fragment: the height, its two neighbours for the slope, the sheet's tone)
        float deckH = deckHeight(deckUv);
        float deckE = 0.0035;
        vec2 deckSlope = (vec2(deckHeight(deckUv + vec2(deckE, 0.)), deckHeight(deckUv + vec2(0., deckE))) - deckH) / deckE;
        float deckSheet = deckHeight(deckUv * 0.043 + 0.17);
        float deckScratch = deckH - 0.3;
        // boots and carts scuff the foot of every wall; hands polish what they reach
        float deckUp = min(abs(deckWorld.y - deckWear.z), abs(deckWorld.y - deckWear.w));
        float deckKick = (1. - smoothstep(0.03, 0.42, deckUp)) * (1. - deckAbs.y) * deckWear.x;
        float deckHand = exp(-pow((deckUp - 1.02) / 0.22, 2.)) * deckWear.y * smoothstep(0.2, 0.5, deckH);
        roughnessFactor = clamp(roughnessFactor + deckScratch * deckKind.z + deckKick * 0.22 * (0.4 + deckH) - deckHand * 0.3, 0.16, 1.);
        diffuseColor.rgb *= (1. + (deckSheet - 0.3) * deckKind.w * 2.) * (1. - deckKick * 0.38 * (0.35 + deckH)) * (1. + deckHand * 0.25);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        {
          vec3 deckN = inverseTransformDirection(normal, viewMatrix);
          deckN = normalize(deckN - (deckU * deckSlope.x + deckV * deckSlope.y) * deckKind.x * 0.02);
          normal = normalize((viewMatrix * vec4(deckN, 0.)).xyz);
        }
      `)
      .replace('#include <opaque_fragment>', `
        ${shade}
        #include <opaque_fragment>
      `);
  };
  // (one program a kind and a room's shade: three caches by this key)
  material.customProgramCacheKey = () => `deck:${kind}:${channel}:${shade.length}:${floors.join()}`;
  material.needsUpdate = true;
  return material;
}

export const dressed = (material) => material?.userData?.deckSurface ?? null;
