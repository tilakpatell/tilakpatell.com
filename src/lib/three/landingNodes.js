// A ship you flew in on, landed into a world live (./landing.js, which draws it), on the node renderer:
// its puffs and its furrow in TSL (Hogwarts, the Shire). The same smoke, earth and cloud, the same
// furrow, as ./landingClassic.js’s GLSL look for a world on the classic renderer (Dot Matrix).
//
//   drawLanding({ scene, renderer, landing, outcome, ground, url, tier }) → ./landing.js’s drawLandingWith in NODES
//   FALCON_URL: the ship’s model

import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, cameraProjectionMatrix, cos, length, mix, modelViewMatrix, positionGeometry, sin, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { drawLandingWith } from './landing';

export { FALCON_URL } from './landing';

const NODES = {
  // a card turned to the eye at its middle and size, shaded as a soft ball, its edge eaten by the noise
  puffs(tile) {
    const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true });
    const p4 = attribute('aAt', 'vec4');
    const l4 = attribute('aLook', 'vec4');
    const c = cos(l4.y);
    const s = sin(l4.y);
    const corner = positionGeometry.xy;
    const turned = vec2(corner.x.mul(c).sub(corner.y.mul(s)), corner.x.mul(s).add(corner.y.mul(c)));
    const mv = modelViewMatrix.mul(vec4(p4.xyz, 1));
    mat.vertexNode = cameraProjectionMatrix.mul(mv.add(vec4(turned.mul(p4.w), 0, 0)));
    const q = uv().sub(0.5).mul(2);
    const r = length(q);
    const cloud = texture(tile, q.mul(0.4).add(vec2(l4.w.mul(7.31), l4.w.mul(3.17)))).r;
    const body = smoothstep(1, 0.2, r.add(cloud.mul(0.5)));
    const top = q.y.mul(0.5).add(0.5);
    // smoke: a sooty grey, lighter where the sky lights its top; earth: a dry brown; the cloud it came
    // out of: white, its underside a cool grey
    const smoke = mix(vec3(0.08, 0.08, 0.085), vec3(0.34, 0.34, 0.36), top);
    const dust = mix(vec3(0.3, 0.24, 0.17), vec3(0.62, 0.53, 0.4), top);
    const white = mix(vec3(0.7, 0.73, 0.78), vec3(1, 1, 1), top);
    mat.colorNode = mix(mix(smoke, dust, l4.z.min(1)), white, l4.z.sub(1).max(0)).mul(cloud.mul(0.4).add(0.8));
    mat.opacityNode = body.mul(l4.x);
    return mat;
  },
  // turned earth, lit: clods and streaks of a darker and a drier earth, its edges broken into the grass
  furrow(tile) {
    const mat = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const grain = texture(tile, uv().mul(vec2(1 / 7, 0.9))).r;
    const fine = texture(tile, uv().mul(vec2(1 / 1.6, 2.3)).add(vec2(0.37, 0.61))).r;
    const across = uv().y.mul(2).sub(1).abs();
    mat.colorNode = mix(vec3(0.07, 0.045, 0.028), vec3(0.2, 0.14, 0.085), grain.mul(0.6).add(fine.mul(0.4)));
    mat.opacityNode = smoothstep(1, 0.5, across.add(grain.sub(0.5).mul(0.6)).add(fine.sub(0.5).mul(0.3)));
    return mat;
  },
};

export const drawLanding = (o) => drawLandingWith(NODES, o);
