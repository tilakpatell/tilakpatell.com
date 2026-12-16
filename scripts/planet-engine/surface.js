// A first TSL port of the ground layers' surface (src/astra/surface/ on main, #3174: GLSL), for the engine's
// proof page only, until the ground layers lane's own TSL port replaces it. It follows that lane's rules where
// the engine has the inputs today:
//  - splat (splat.js): bedrock past the angle of repose (groundfields.js's REPOSE, by slope alone: no crest
//    field yet), scree on slopes near repose, the rest grass and soil, snow above the snowline at the
//    latitude (snowlineAt, its band) sliding off steep ground;
//  - tiling (tiling.js): each layer's scan read triplanar on the planet-anchored tile place (the engine's
//    tilePosition, wrapped at 4,096 m), at the scan's own size (cover.js's COVER_SIZE), with its normal map;
//  - no flow, moisture, crest or ground clock yet: those come with the fields (slice 5) and the lane's port.
//
//   groundLook({ THREE, tsl, nodes, R, eye }) → { colorNode, normalNode, roughnessNode, update(eye) }
//     nodes: the engine's (createGround's extend); R: the world's radius, metres; eye: the eye, float64 [x, y, z]

const SCANS = [['rock', 2.7, 0.78], ['scree', 3, 0.85], ['soil', 2, 0.9], ['grass', 2, 0.95], ['snow', 2, 0.55]];
const REPOSE = [0.42, 0.75];
const SCREE = [0.25, 0.5];
const SNOWLINE = 5000, SNOW_POW = 2.2, SNOW_BAND = 400;

export function groundLook({ THREE, tsl, nodes, R }) {
  const { abs, clamp, cos, dot, float, length, max, normalize, pow, smoothstep, sqrt, texture, uniform, vec3, asin, positionWorld, transformNormalToView } = tsl;
  const loader = new THREE.TextureLoader();
  const load = (url, srgb) => {
    const t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const eyeU = uniform(new THREE.Vector3());
  const n = normalize(nodes.normal), up = normalize(nodes.up);
  // the planes' weights: past a dead zone, sharpened, so a cliff reads its side planes and never the top one stretched
  const w0 = pow(max(abs(n).sub(0.2), 0), vec3(4));
  const w = w0.div(w0.x.add(w0.y).add(w0.z).add(1e-5));
  const p = nodes.tilePosition;
  const tri = (tex, size) => texture(tex, p.yz.div(size)).mul(w.x).add(texture(tex, p.xz.div(size)).mul(w.y)).add(texture(tex, p.xy.div(size)).mul(w.z));
  const maps = SCANS.map(([name, size, rough]) => ({ colour: tri(load(`/astra/cover/cover_${name}.webp`, true), size), normal: tri(load(`/astra/cover/cover_${name}_n.webp`, false), size), rough }));

  // what the land is here
  const cosT = clamp(dot(n, up), 0.05, 1);
  const steep = sqrt(float(1).sub(cosT.mul(cosT))).div(cosT); // rise over run
  const height = length(positionWorld.add(eyeU)).sub(R);
  const lat = asin(clamp(up.y, -1, 1));
  const line = float(SNOWLINE).mul(pow(cos(lat), SNOW_POW));
  const rock = smoothstep(REPOSE[0], REPOSE[1], steep);
  const scree = float(1).sub(rock).mul(smoothstep(SCREE[0], SCREE[1], steep));
  const loose = float(1).sub(rock).sub(scree);
  const grass = loose.mul(float(1).sub(smoothstep(1500, 3200, height)).mul(0.75));
  const soil = loose.sub(grass);
  const snow = smoothstep(line.sub(SNOW_BAND), line.add(SNOW_BAND), height).mul(float(1).sub(smoothstep(0.7, 1.2, steep)));
  const keep = float(1).sub(snow);
  const weights = [rock.mul(keep), scree.mul(keep), soil.mul(keep), grass.mul(keep), snow];

  const sum = (pick) => weights.reduce((acc, wt, k) => acc.add(pick(maps[k]).mul(wt)), vec3(0));
  const colorNode = sum((m) => m.colour.rgb);
  // the scans' tangent normals, laid on the surface as a bump: their tilt off flat, in the surface's own frame
  const bumpT = sum((m) => m.normal.rgb.mul(2).sub(1));
  const t1 = normalize(vec3(up.y, up.z, up.x).sub(n.mul(dot(n, vec3(up.y, up.z, up.x)))));
  const t2 = normalize(n.cross(t1));
  const bent = normalize(n.add(t1.mul(bumpT.x).add(t2.mul(bumpT.y)).mul(0.6)));
  const roughnessNode = weights.reduce((acc, wt, k) => acc.add(wt.mul(maps[k].rough)), float(0));
  return {
    colorNode, roughnessNode,
    normalNode: normalize(transformNormalToView(bent)),
    update(eye) { eyeU.value.set(eye[0], eye[1], eye[2]); },
  };
}
