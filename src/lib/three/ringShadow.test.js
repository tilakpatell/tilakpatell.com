import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyLight } from './bodyLight';
import { PLANET_SHADE_GLSL, RING_SHADE, RING_THROUGH_GLSL, installRingShadows, planetOnRing, planetShadeAt, planetUniforms, ringOnBody, ringThrough, ringUniforms } from './ringShadow';

const compile = (mat, lib = THREE.ShaderLib.standard) => {
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  mat.onBeforeCompile(shader);
  return shader;
};

describe('the light through a ring, by its slant (ringThrough)', () => {
  it('straight through, lets 1 − 0.85α through; nothing taken where there is no ring', () => {
    for (const a of [0, 0.3, 0.7, 1]) expect(ringThrough(a, 1)).toBeCloseTo(1 - RING_SHADE.ring * a, 12);
    for (const mu of [1, 0.3, 0.05, 0]) expect(ringThrough(0, mu)).toBe(1);
  });
  it('deepens as the star nears the ring’s plane, as an optical depth along the way does (Beer–Lambert)', () => {
    const a = 0.5;
    const tau = -Math.log(1 - RING_SHADE.ring * a); // (the depth straight through)
    for (const mu of [1, 0.6, 0.3, 0.1]) expect(ringThrough(a, mu)).toBeCloseTo(Math.exp(-tau / mu), 12);
    let last = 1;
    for (const mu of [1, 0.8, 0.5, 0.3, 0.2, 0.1, 0.05]) {
      expect(ringThrough(a, mu)).toBeLessThan(last);
      last = ringThrough(a, mu);
    }
    // (edge-on, no further than at its grazing cosine; and either side of the ring alike)
    expect(ringThrough(a, 0)).toBe(ringThrough(a, RING_SHADE.grazing));
    expect(ringThrough(a, -0.4)).toBe(ringThrough(a, 0.4));
  });
  it('is the same sum in GLSL', () => {
    expect(RING_THROUGH_GLSL).toContain(`pow( max( 1.0 - ${RING_SHADE.ring.toFixed(3)} * alpha, 0.0 ), 1.0 / max( abs( mu ), ${RING_SHADE.grazing.toFixed(3)} ) )`);
  });
});

describe('the ring’s shadow on its planet (ringOnBody)', () => {
  it('dims the world’s own star by the ring, inside bodyLight’s light loop and nowhere else', () => {
    const mat = new THREE.MeshStandardMaterial();
    const u = ringUniforms();
    ringOnBody(mat, u);
    bodyLight(mat, { key: { value: new THREE.Vector3(0, 1, 0) }, sun: new THREE.Vector3(1, 0, 0) });
    const { vertexShader, fragmentShader, uniforms } = compile(mat);
    expect(uniforms.uRingMap).toBe(u.uRingMap);
    expect(uniforms.uRingC).toBe(u.uRingC);
    expect(vertexShader).toContain('vShadeW = ( modelMatrix * shadeW ).xyz;');
    // (defined before the loop that asks for it)
    expect(fragmentShader.indexOf('#define BODY_SHADE')).toBeLessThan(fragmentShader.indexOf('directLight.color *= bodyShade( uKeySunW );'));
    expect(fragmentShader).toContain('float bodyShade( vec3 toSun )');
    expect(fragmentShader).toContain('return ringThrough( uRingAlpha * textureLod( uRingMap, vec2( u, 0.5 ), 0.0 ).a, facing );');
    expect(fragmentShader).toContain('float ringThrough( float alpha, float mu )');
    // (its program told apart, both hooks in its key)
    expect(mat.customProgramCacheKey()).toBe('sun-body-dark-ring-shade');
  });
});

describe('the planet’s shadow on its ring (planetOnRing)', () => {
  it('on a lit ring takes the direct light only, the ambient kept', () => {
    const mat = new THREE.MeshStandardMaterial({ transparent: true });
    const u = planetUniforms();
    planetOnRing(mat, u);
    const { fragmentShader, vertexShader, uniforms } = compile(mat);
    expect(uniforms.uPlanetR).toBe(u.uPlanetR);
    expect(vertexShader).toContain('shadeW = instanceMatrix * shadeW;'); // (instanced rocks too)
    expect(fragmentShader).toContain('reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade;');
    expect(fragmentShader).not.toContain('diffuseColor.rgb *= mix(');
    expect(mat.customProgramCacheKey()).toBe('planet-shade');
  });
  it('on an unlit ring darkens its colour to what the sky gives it', () => {
    const mat = new THREE.MeshBasicMaterial({ transparent: true });
    planetOnRing(mat, planetUniforms());
    const { fragmentShader } = compile(mat, THREE.ShaderLib.basic);
    expect(fragmentShader).toContain(`diffuseColor.rgb *= mix( ${RING_SHADE.dark.toFixed(3)}, 1.0, planetShade() );`);
    expect(mat.customProgramCacheKey()).toBe('planet-shade-basic');
  });
});

describe('installRingShadows', () => {
  // a world of radius 10, scaled by 2 in its group, its ring tilted in a group of its own (as planets.js’s are)
  const world = () => {
    const group = new THREE.Group();
    group.scale.setScalar(2);
    group.position.set(100, 0, -50);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshStandardMaterial());
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(10.2, 16, 8), new THREE.MeshStandardMaterial());
    const tilt = new THREE.Group();
    tilt.rotation.x = Math.PI / 2 - 0.4;
    const map = new THREE.Texture();
    const disc = new THREE.Mesh(new THREE.RingGeometry(13, 19, 32, 1), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5 }));
    tilt.add(disc);
    group.add(planet, cloud, tilt);
    return { group, planet, cloud, disc, map, ring: { mesh: disc, inner: 13, outer: 19 } };
  };

  it('puts the ring and the planet where they are in the world, each frame', () => {
    const w = world();
    const sun = new THREE.Vector3(1, 0, 0);
    const tick = installRingShadows({ planet: w.planet, lit: [w.planet, w.cloud], ring: w.ring, sun });
    tick();
    const ru = compile(w.planet.material).uniforms;
    expect(ru.uRingC.value.toArray()).toEqual([100, 0, -50]);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.4, 0, 0)));
    expect(ru.uRingN.value.distanceTo(n)).toBeLessThan(1e-9);
    expect([ru.uRingIn.value, ru.uRingOut.value]).toEqual([26, 38]);
    expect(ru.uRingMap.value).toBe(w.map);
    expect(ru.uRingAlpha.value).toBe(0.5);
    // (its clouds take the same ring)
    expect(compile(w.cloud.material).uniforms.uRingC).toBe(ru.uRingC);
    const pu = compile(w.disc.material, THREE.ShaderLib.basic).uniforms;
    expect(pu.uPlanetR.value).toBeCloseTo(20, 5); // (its sphere's bound, in float32)
    expect(pu.uPlanetC.value.toArray()).toEqual([100, 0, -50]);
    expect(pu.uPlanetSun.value).toBe(sun);
    // (moved, it follows)
    w.group.position.x = 140;
    tick();
    expect(ru.uRingC.value.x).toBe(140);
    expect(pu.uPlanetC.value.x).toBe(140);
  });

  it('where bodyLight is not on, the ring still takes the planet’s shadow and the planet takes nothing', () => {
    const w = world();
    installRingShadows({ planet: w.planet, lit: [], ring: w.ring, sun: new THREE.Vector3(1, 0, 0) })();
    expect(w.planet.material.onBeforeCompile.toString()).not.toContain('ring-shade');
    expect(Object.hasOwn(w.planet.material, 'customProgramCacheKey')).toBe(false);
    expect(w.disc.material.customProgramCacheKey()).toBe('planet-shade-basic');
  });

  it('puts its rocks in the planet’s shadow too, and a rock’s material swapped in later (meshyProps.js’s upgrade)', () => {
    const w = world();
    const rocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 4);
    w.disc.parent.add(rocks);
    const sun = new THREE.Vector3(1, 0, 0);
    const tick = installRingShadows({ planet: w.planet, lit: [], ring: { ...w.ring, shaded: [rocks] }, sun });
    tick();
    const first = compile(rocks.material);
    expect(first.vertexShader).toContain('shadeW = instanceMatrix * shadeW;');
    expect(first.fragmentShader).toContain('reflectedLight.directDiffuse *= shade;');
    // (the ring and its rocks share the planet's place and size)
    expect(first.uniforms.uPlanetC).toBe(compile(w.disc.material, THREE.ShaderLib.basic).uniforms.uPlanetC);
    // a rock straight behind the planet from its star is dark, one beside it lit, one on the star's side lit
    const C = first.uniforms.uPlanetC.value;
    const R = first.uniforms.uPlanetR.value;
    expect(planetShadeAt(C.clone().add(new THREE.Vector3(-1.5 * R, 0, 0)), C, R, sun)).toBe(0);
    expect(planetShadeAt(C.clone().add(new THREE.Vector3(-1.5 * R, 0, 1.2 * R)), C, R, sun)).toBe(1);
    expect(planetShadeAt(C.clone().add(new THREE.Vector3(1.5 * R, 0, 0)), C, R, sun)).toBe(1);
    // (its edge soft, as the GLSL's: half lit at the planet's rim)
    expect(planetShadeAt(C.clone().add(new THREE.Vector3(-1.5 * R, 0, R)), C, R, sun)).toBeCloseTo(0.5, 6);
    expect(PLANET_SHADE_GLSL).toContain(`smoothstep( uPlanetR * ${(1 - RING_SHADE.soft).toFixed(3)}, uPlanetR * ${(1 + RING_SHADE.soft).toFixed(3)}, d )`);
    // its model comes and its material is swapped: the next tick hooks the new one, once
    const swapped = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    rocks.material = swapped;
    tick();
    expect(swapped.customProgramCacheKey()).toBe('planet-shade');
    tick();
    expect(swapped.customProgramCacheKey()).toBe('planet-shade');
    expect(compile(swapped).uniforms.uPlanetR).toBe(first.uniforms.uPlanetR);
  });
});
