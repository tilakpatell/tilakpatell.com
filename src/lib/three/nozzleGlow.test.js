import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ENGINE_KINDS } from '../flight/engineKinds';
import { GLOW, MOST, bankShader, glowAt, lightAt, litByThroat, shownThrough, taughtNozzles, teachNozzles } from './nozzleGlow';

const std = () => ({ vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

describe('an engine’s glow and light on the ship’s own faces', () => {
  it('peaks at the throat’s middle, falls fast across it to the wall’s share, and up the wall to a dark lip', () => {
    for (const [name, row] of Object.entries(ENGINE_KINDS)) {
      const g = row.glow;
      const centre = glowAt(0, 1, g);
      const mid = glowAt(0.5, 1, g);
      const rim = glowAt(0.88, 1, g);
      const wall = glowAt(1, 0.5, g);
      const lip = glowAt(1, 0, g);
      expect(centre, name).toBeCloseTo(g.throat);
      expect(mid, name).toBeLessThan(centre * 0.5);
      expect(rim, name).toBeLessThan(mid * 0.6);
      // the throat's rim meets the wall beside it: no step where the plate ends
      expect(rim / g.throat, name).toBeCloseTo(glowAt(1, 1, g) / g.throat, 1);
      expect(glowAt(1, 1, g), name).toBeGreaterThanOrEqual(g.throat * GLOW.side);
      // the wall is lit by the whole throat, whatever its radius, and falls up the bell to the lip
      expect(wall, name).toBeLessThan(rim);
      expect(wall, name).toBeGreaterThan(lip);
      expect(glowAt(0.2, 0.5, g), name).toBeCloseTo(wall, 6);
      expect(lip, name).toBeLessThan(0.1);
      // HDR: the throat over the film's white, the rim and the lip under it
      expect(centre, name).toBeGreaterThan(1);
      expect(rim, name).toBeLessThan(centre * 0.25);
    }
    // (the table's `rim` is what the shader gives at 0.88 of the radius)
    expect(glowAt(0.88, 1, ENGINE_KINDS.ion.glow)).toBeCloseTo(ENGINE_KINDS.ion.glow.rim, 1);
    // boosting, an ion drive's middle radius is under the film's white: its own colour shows, not a white dome
    expect(glowAt(0.5, 1, ENGINE_KINDS.ion.glow)).toBeLessThan(1);
  });

  it('lights a face as a disc does: finite at the mouth, the inverse square far off, nought at its reach', () => {
    const at = (d, along = 1) => lightAt({ d, r: 1, reach: 8, along, depth: 3 });
    expect(at(0)).toBeCloseTo(4);
    expect(at(1)).toBeGreaterThan(at(2));
    expect(at(4) / at(2)).toBeLessThan(0.3); // (near the inverse square, less the window)
    expect(at(8)).toBe(0);
    expect(at(9)).toBe(0);
    let last = Infinity;
    for (let d = 0.1; d <= 8; d += 0.1) {
      expect(at(d)).toBeLessThanOrEqual(last);
      last = at(d);
    }
  });

  it('lights only what can see the throat through the mouth, and a little round the lip', () => {
    const at = (d, along) => lightAt({ d, r: 1, reach: 8, along, depth: 3.7 });
    // down the axis the whole throat shows; off it the bell's wall hides it, fast for a deep bell
    expect(shownThrough(1, 3.7)).toBeCloseTo(1, 6);
    expect(shownThrough(Math.cos(0.2), 3.7)).toBeLessThan(0.6);
    expect(shownThrough(Math.cos(0.6), 3.7)).toBe(0);
    expect(shownThrough(Math.cos(0.6), 0.5)).toBeGreaterThan(0.3); // (a shallow bell shows it further round)
    expect(shownThrough(0, 0.5)).toBe(0);
    expect(shownThrough(-0.5, 0.5)).toBe(0);
    // beside the mouth and forward of it (the stern's plates, a fighter's wing roots) only the lip's haze reaches
    expect(at(2, 0)).toBeLessThan(at(2, 1) * 0.08);
    expect(at(2, 0)).toBeGreaterThan(0);
    expect(at(3, -0.5)).toBe(0);
    expect(at(2, -1)).toBe(0);
  });

  it('lights the bell from its throat: a face that looks at the throat takes it, one that looks out of the mouth does not', () => {
    const depth = 3.7;
    // (in nozzle radii: the mouth at 0, the gas leaving down +z, the throat a disc at z −depth)
    const toAxis = (x) => [-Math.sign(x), 0, 0];
    // a vane just in front of the throat: its side toward the throat lit, its face toward the mouth dark
    expect(litByThroat([0.3, 0, -depth + 0.3], [0, 0, -1], depth)).toBeGreaterThan(0.3);
    expect(litByThroat([0.3, 0, -depth + 0.3], [0, 0, 1], depth)).toBe(0);
    // the wall, its normal to the axis, brightest half a radius above the throat (closer, it takes it at a graze)
    // and falling from there to a dark lip
    let last = Infinity;
    for (let z = -depth + 0.5; z <= 0; z += 0.25) {
      const f = litByThroat([1, 0, z], toAxis(1), depth);
      expect(f).toBeLessThan(last);
      last = f;
    }
    expect(last).toBeLessThan(0.05);
    expect(litByThroat([1, 0, -depth + 0.5], toAxis(1), depth)).toBeGreaterThan(10 * last);
    // nothing behind the throat's plane takes its light, and the shares stay under a whole hemisphere's
    expect(litByThroat([0, 0, -depth - 0.2], [0, 0, 1], depth)).toBe(0);
    expect(litByThroat([0, 0, -depth + 0.05], [0, 0, -1], depth)).toBeLessThanOrEqual(1);
    // the same at any size: it is a share of the view, not a distance
    expect(litByThroat([0.4, 0.2, -2], [0, -0.6, -0.8], depth)).toBeGreaterThan(0);
  });

  it('puts the glow and the light into three’s standard shader, and nothing that is a card', () => {
    const out = bankShader(std());
    expect(out.swapped).toBe(true);
    expect(out.fragmentShader).toContain('totalEmissiveRadiance +=');
    expect(out.fragmentShader).toContain('RE_Direct(bankLight');
    // the light goes in after the scene's own, before the maps: the chunk no other teacher writes out
    expect(out.fragmentShader.indexOf('RE_Direct(bankLight')).toBeLessThan(out.fragmentShader.indexOf('#include <lights_fragment_maps>'));
    expect(out.fragmentShader.indexOf('#include <lights_fragment_begin>')).toBeLessThan(out.fragmentShader.indexOf('RE_Direct(bankLight'));
    // a face inside a nozzle takes the glow and not the light
    expect(out.fragmentShader).toContain('bankInside < 0.5');
    expect(out.vertexShader).toContain('vBankPos =');
    expect(out.fragmentShader).toContain(`exp(-${GLOW.core.toFixed(2)} * rho * rho)`);
    expect(out.fragmentShader).toContain(`smoothstep(${GLOW.plate.toFixed(2)}, 1.0, deep)`);
    // (which face is the throat's goes by its depth, never by its normal: a ribbed liner glowed in rings)
    expect(out.fragmentShader).not.toMatch(/float spread = [^;]*bankN/);
    // (and still after the space light's finish has written lights_fragment_begin out whole)
    const finished = std();
    finished.fragmentShader = finished.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
    expect(bankShader(finished).swapped).toBe(true);
    // every name it declares in the glow's block is declared once (a second `across` once stopped every hull compiling)
    const from = out.fragmentShader.indexOf('float bankInside = 0.0;');
    const block = out.fragmentShader.slice(from, out.fragmentShader.indexOf('uBankGlow.z * wall', from));
    const declared = [...block.matchAll(/\b(?:float|vec3|vec2|int)\s+(\w+)\s*=/g)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(10);
    // (`d` and `r` are also the light's, further down: counted here once each)
    expect(declared.filter((n, i) => declared.indexOf(n) !== i)).toEqual(['bankN']); // (once for a flat-shaded face, once for a smooth one)
    // a shader with nowhere to put it is left as it was, and says so
    expect(bankShader({ vertexShader: 'void main() {}', fragmentShader: 'void main() {}' }).swapped).toBe(false);
  });

  it('teaches a lit material once, on top of what it was taught before, and keeps its own bank’s uniforms', () => {
    const m = new THREE.MeshStandardMaterial();
    let earlier = 0;
    m.onBeforeCompile = () => earlier++;
    m.customProgramCacheKey = () => 'livery';
    const uniforms = { uBankGlow: { value: new THREE.Vector4() } };
    const frame = { uBankFromModel: { value: new THREE.Matrix4() }, uBankToModel: { value: new THREE.Matrix3() } };
    expect(teachNozzles(m, uniforms, 7, frame)).toBe(true);
    expect(teachNozzles(m, uniforms, 7, frame)).toBe(false);
    expect(m.customProgramCacheKey()).toBe('livery|bank7');
    const sh = { uniforms: {}, ...std() };
    m.onBeforeCompile(sh, null);
    expect(earlier).toBe(1);
    expect(sh.uniforms.uBankGlow).toBe(uniforms.uBankGlow);
    expect(sh.uniforms.uBankFromModel).toBe(frame.uBankFromModel);
    expect(sh.uniforms.uBankTime).toBeDefined();
    expect(sh.uniforms.uBankLayer.value).toBe(0);
    // the model's own engine layer glows whichever way its normals were left
    const layer = new THREE.MeshStandardMaterial();
    layer.userData.engineLayer = true;
    teachNozzles(layer, uniforms, 7, frame);
    const lsh = { uniforms: {}, ...std() };
    layer.onBeforeCompile(lsh, null);
    expect(lsh.uniforms.uBankLayer.value).toBe(1);
    expect(sh.fragmentShader).toContain('#define BANK_N 7');
    // (in the shader's own text: a copy of a standard material has its defines put back as they were made)
    expect(m.clone().defines).toEqual({ STANDARD: '' });
    // (the mark is not copied with the material: a copy is not taught, and is taught again)
    expect(taughtNozzles(m.clone())).toBeNull();
    expect(Object.keys(m.userData)).not.toContain('engineBank');
    // a copy another teacher made that carries the hook (the livery's) is lit as its source; taught again, the
    // shader is still written once, with the later bank's uniforms
    const carried = m.clone();
    carried.onBeforeCompile = m.onBeforeCompile;
    const first = { uniforms: {}, ...std() };
    carried.onBeforeCompile(first, null);
    expect(first.uniforms.uBankGlow).toBe(uniforms.uBankGlow);
    const later = { uBankGlow: { value: new THREE.Vector4() } };
    expect(teachNozzles(carried, later, 7, frame)).toBe(true);
    const twice = { uniforms: {}, ...std() };
    carried.onBeforeCompile(twice, null);
    expect(twice.uniforms.uBankGlow).toBe(later.uBankGlow);
    expect(twice.fragmentShader.match(/uniform vec4 uBankGlow;/g)).toHaveLength(1);
    expect(twice.fragmentShader.match(/RE_Direct\(bankLight/g)).toHaveLength(1);
    // an unlit material, or a shader of its own, is left alone; a ship has no more nozzles than MOST
    expect(teachNozzles(new THREE.MeshBasicMaterial(), uniforms, 7, frame)).toBe(false);
    const many = new THREE.MeshStandardMaterial();
    teachNozzles(many, uniforms, 99, frame, { parts: true });
    const big = { uniforms: {}, ...std() };
    many.onBeforeCompile(big, null);
    expect(big.fragmentShader).toContain(`#define BANK_N ${MOST}`);
    expect(big.vertexShader).toContain('#define BANK_PARTS');
    expect(many.customProgramCacheKey()).toMatch(/\|bank32p$/);
  });
});
