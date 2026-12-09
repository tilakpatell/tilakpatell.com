import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { FACES, FACE_VERT, SKY_VERT, fieldsFrag, lookFrag, skyMaterial } from './shaders';

const NOISE = 'float hash3(vec3 p) { return 0.0; } float fbm4(vec3 p) { return 0.0; } float fbm7(vec3 p) { return 0.0; }';
const at = (m, s, t) => new THREE.Vector3(s, t, 1).applyMatrix3(m).toArray().map((v) => v + 0); // (no −0)

describe('the sky’s shaders', () => {
  it('sends each face’s middle out its own way, by the cube map’s rule', () => {
    const out = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    FACES.forEach((m, i) => expect(at(m, 0, 0)).toEqual(out[i]));
    // (on +x, s runs to −z and t to −y; on +y, t runs to +z; on −z, s runs to −x)
    expect(at(FACES[0], 1, 0)).toEqual([1, 0, -1]);
    expect(at(FACES[0], 0, 1)).toEqual([1, -1, 0]);
    expect(at(FACES[1], 1, 0)).toEqual([-1, 0, 1]);
    expect(at(FACES[2], 0, 1)).toEqual([0, 1, 1]);
    expect(at(FACES[3], 0, 1)).toEqual([0, -1, -1]);
    expect(at(FACES[4], 1, 1)).toEqual([1, -1, 1]);
    expect(at(FACES[5], 1, 0)).toEqual([-1, 0, -1]);
  });

  it('reads every shape at the drift, the noise handed in, and no colour', () => {
    const src = fieldsFrag(NOISE);
    expect(src).toContain(NOISE);
    // (the twist, three fields of one cube and four of the other: each lookup walked by the drift)
    expect(src.match(/\+ uDrift\b/g)).toHaveLength(8);
    expect(src).toContain('#ifdef FIELD_B');
    expect(src).not.toContain('colorspace_fragment');
  });

  it('colours them by where the ship is, with no deep noise worked out a frame', () => {
    const src = lookFrag(NOISE);
    for (const u of ['uFieldA', 'uFieldB', 'uGasA', 'uGasB', 'uGasMix', 'uCore', 'uNear', 'uSide', 'uInside', 'uTexel', 'uLit', 'uDeep', 'uOld', 'uYoung', 'uBand']) expect(src).toContain(`${u};`);
    expect(src.replace(NOISE, '')).not.toMatch(/fbm[47]\(/);
  });

  it('scatters the galaxy’s faint stars over the dark as the Star Wars galaxy does, none out between the galaxies', () => {
    const src = lookFrag(NOISE);
    // (galaxy/sky.js's LOOK_FRAG's scatter, its strength ./index.js's LOOK.scatter, held to where there is a band)
    expect(src).toMatch(/tint \* \(s1\.x \* q1 \* q1 \* q1 \+ s2\.x \* q2 \* q2\) \* SCATTER \* dim \* uLit \* uBand/);
  });

  it('declares no word GLSL keeps back', () => {
    for (const s of [lookFrag(NOISE), fieldsFrag(NOISE), FACE_VERT, SKY_VERT]) expect(reservedIn(s)).toEqual([]);
  });

  it('makes a material that neither tests nor writes depth unless told to', () => {
    const m = skyMaterial({ vertexShader: FACE_VERT, fragmentShader: 'void main() {}' });
    expect(m.isShaderMaterial).toBe(true);
    expect(m.depthTest).toBe(false);
    expect(m.depthWrite).toBe(false);
    expect(skyMaterial({ depthTest: true }).depthTest).toBe(true);
    m.dispose();
  });
});
