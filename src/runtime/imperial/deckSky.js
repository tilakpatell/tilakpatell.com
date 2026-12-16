// Space beyond a new room's glass (the gunnery room's viewport): the stars,
// and the world the ship stands off with its lit face and its air, in true
// directions, where ./outsideState.js says they are. A plane that writes no
// depth and is drawn first, so the hull beyond the glass (./bow.js) draws
// over it. The bridge keeps the owner's own sky; this is for rooms added since.
//
//   createSky() → { material, set(outside) }

import * as T from 'three';

export function createSky() {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    uniforms: { uSun: { value: new T.Vector3(0, 1, 0) }, uWorld: { value: new T.Vector4(0, -1, 0, 0) }, uSea: { value: new T.Vector3() }, uCloud: { value: new T.Vector3() }, uAir: { value: new T.Vector3() } },
    vertexShader: `
      varying vec3 dir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        dir = world.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 dir;
      uniform vec3 uSun, uSea, uCloud, uAir;
      uniform vec4 uWorld;
      float hash(vec2 p) { vec3 x = fract(p.xyx * .1031); x += dot(x, x.yzx + 33.33); return fract((x.x + x.y) * x.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
      float fbm(vec2 p) { float x = 0., a = .5; for (int i = 0; i < 6; i++) { x += a * noise(p); p = mat2(1.7, 1.2, -1.2, 1.7) * p + 12.3; a *= .52; } return x; }
      void main() {
        vec3 d = normalize(dir);
        vec2 q = vec2(atan(d.x, -d.z), asin(d.y));
        float aa = length(fwidth(q));
        vec3 c = vec3(.001, .002, .005);
        for (int i = 0; i < 3; i++) {
          float n = 22. + float(i) * 24.;
          vec2 grid = q * n + 9.37;
          float a = hash(floor(grid)), b = hash(floor(grid) + 71.);
          float r = length(fract(grid) - vec2(.15 + .7 * b, .15 + .7 * hash(floor(grid) + 2.)));
          float fall = max(.009, n * aa * .31);
          c += mix(vec3(1., .86, .7), vec3(.72, .86, 1.), b) * pow(a, 12.) * (exp(-r * r / fall / fall) * 2.2 + exp(-r * 21.) * .12);
        }
        float size = uWorld.w;
        float t = dot(d, uWorld.xyz);
        float delta = t * t - 1. + size * size;
        float day = clamp(.5 + dot(d, uSun) * .9, .04, 1.);
        if (size > 0. && t > 0.) {
          if (delta > 0.) {
            vec3 n = normalize(d * (t - sqrt(delta)) - uWorld.xyz);
            float lit = max(dot(n, uSun), 0.) * .92 + .02;
            vec2 p = n.xz * 11.;
            float f = fbm(p * 1.6 + fbm(p));
            c = mix(uSea, uCloud, smoothstep(.34, .9, fbm(p * 5. + f * 3.5) * .58 + f * .6)) * lit * 1.3;
            c += uAir * .4 * exp(-delta * 12.) * day;
          }
          c += day * uAir * (exp(-abs(delta) * 40.) + exp(-abs(delta) * 300.) * 1.5);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return {
    material,
    set(outside) {
      const u = material.uniforms, w = outside.world;
      u.uSun.value.fromArray(outside.sun);
      u.uWorld.value.set(...(w?.dir ?? [0, -1, 0]), w?.radius ?? 0);
      if (w) {
        u.uSea.value.fromArray(w.sea);
        u.uCloud.value.fromArray(w.cloud);
        u.uAir.value.fromArray(w.air);
      }
    },
  };
}
