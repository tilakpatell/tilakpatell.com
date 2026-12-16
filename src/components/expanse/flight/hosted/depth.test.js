import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FALL, KEPT, SCREEN_POINT, STAND, hostedDepth, hostedScreen, hostedShade, shadeShader } from './depth';
import { groundDepthOf } from '../../../../lib/three/light/hostShade';
import { dropAt } from './frame';

describe('a hosted planet’s leaves in the depth alone', () => {
  it('writes depth and no colour, at the planet’s radius', () => {
    const m = hostedDepth(3.1e6);
    expect(m.colorWrite).toBe(false);
    expect(m.depthWrite).toBe(true);
    expect(m.depthTest).toBe(true);
    expect(m.isMeshBasicMaterial).toBe(true);
    expect(m.userData.radius).toBe(3.1e6);
    const shader = shadeShader({ uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }, 3.1e6, { kept: false });
    expect(shader.uniforms.uRadius.value).toBe(3.1e6);
    expect(shader.vertexShader).toContain(FALL);
    expect(shader.fragmentShader).toBe(THREE.ShaderLib.basic.fragmentShader);
  });

  it('puts a vertex down by the sphere’s fall at its distance from the eye, as the frame does', () => {
    // (the GLSL's sum, in JS: R (1 − cos(d / R)))
    const fall = (dx, dz, R) => R * (1 - Math.cos(Math.hypot(dx, dz) / R));
    for (const [dx, dz] of [[0, 0], [300, -400], [12000, 9000]]) expect(fall(dx, dz, 3.1e6)).toBeCloseTo(dropAt(dx, dz, 3.1e6), 9);
  });
});

describe('a hosted planet’s leaves with the sun’s shadow on Astra’s ground', () => {
  it('is a lit white face, multiplied into what Astra drew', () => {
    const m = hostedShade(3.1e6);
    expect(m.isMeshLambertMaterial).toBe(true);
    expect(m.color.getHex()).toBe(0xffffff);
    expect(m.blending).toBe(THREE.CustomBlending);
    expect(m.blendSrc).toBe(THREE.ZeroFactor);
    expect(m.blendDst).toBe(THREE.SrcColorFactor);
    expect(m.name).toBe('flight-ground-hosted');
  });
  it('falls with Astra’s sphere and writes the light kept, nothing after it', () => {
    const shader = shadeShader({ uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, 3.1e6);
    expect(shader.uniforms.uRadius.value).toBe(3.1e6);
    expect(shader.vertexShader).toContain(FALL);
    expect(shader.fragmentShader).toContain(KEPT);
    expect(shader.fragmentShader).not.toContain('#include <opaque_fragment>');
    expect(KEPT).toContain('return;');
  });
});

describe('the screen’s face: the sun’s shadow on Astra’s depth', () => {
  it('rebuilds each pixel’s point from Astra’s depth and writes the light kept, over the whole frame', () => {
    const screen = { uGroundDepth: { value: null } };
    const shader = shadeShader({ uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, 3.1e6, { screen });
    expect(shader.uniforms.uGroundDepth).toBe(screen.uGroundDepth);
    expect(shader.vertexShader).toContain('gl_Position = vec4( position.xy, 0.0, 1.0 );');
    expect(shader.fragmentShader).toContain(SCREEN_POINT);
    expect(shader.fragmentShader).toContain('normal = normalize( ( viewMatrix * vec4( flightN, 0.0 ) ).xyz );');
    expect(shader.fragmentShader).toContain(KEPT);
    // (the point is set before the light is worked out)
    expect(shader.fragmentShader.indexOf(SCREEN_POINT)).toBeLessThan(shader.fragmentShader.indexOf(KEPT));
    expect(STAND).toContain('#define vSunShadowWorldPosition flightP');
  });
  it('draws only when Astra kept its ground’s depth this frame, from the camera’s own matrices', () => {
    const s = hostedScreen(3.1e6, { groundDepthOf });
    expect(s.mesh.visible).toBe(false);
    expect(s.mesh.userData.receiveOnly).toBe(true);
    const camera = new THREE.PerspectiveCamera(62, 16 / 9, 1, 48000);
    camera.position.set(3, 40, 2);
    camera.updateMatrixWorld();
    const texture = { isDepthTexture: true };
    expect(s.update({ groundDepth: { texture, planes: [1, 48000], size: [960, 540] } }, camera)).toBe(true);
    expect(s.mesh.visible).toBe(true);
    expect(s.material.depthTest).toBe(false);
    // (drawn before everything of the site's: it multiplies Astra's colour, not the ship over it)
    const others = [new THREE.Mesh(), Object.assign(new THREE.Mesh(), { renderOrder: 1000 }), Object.assign(new THREE.Mesh(), { renderOrder: -1000 })];
    for (const o of others) expect(s.mesh.renderOrder).toBeLessThan(o.renderOrder);
    expect(s.update({ groundDepth: null }, camera)).toBe(false);
    expect(s.mesh.visible).toBe(false);
    s.dispose();
  });
});
