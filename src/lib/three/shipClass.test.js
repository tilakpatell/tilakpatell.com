import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLASSES, classOf, settle } from './shipClass';

const std = (o) => new THREE.MeshStandardMaterial(o);
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('a ship’s material read as what it is', () => {
  it('the classes hold the ranges a measured surface has', () => {
    expect(CLASSES.paint).toEqual({ metalness: 0, roughness: [0.35, 0.75], least: 0.04 });
    expect(CLASSES.metal).toEqual({ metalness: 1, roughness: [0.15, 0.45], least: 0.15 });
    expect(CLASSES.glass).toEqual({ metalness: 0, roughness: [0, 0.05] });
  });

  it('names glass, lights, metal and paint', () => {
    expect(classOf(std({ name: 'xwing_glass', metalness: 0, roughness: 0.04 }))).toBe('glass');
    expect(classOf(std({ name: 'Windows_Shader1', metalness: 0.19 }))).toBe('glass');
    expect(classOf(std({ name: 'viewport' }))).toBe('glass');
    expect(classOf(std({ name: 'Drive', emissive: 0xffffff, emissiveMap: new THREE.Texture() }))).toBe('light');
    expect(classOf(std({ name: 'lamps', emissive: 0x334455 }))).toBe('light');
    expect(classOf(std({ name: 'xwing_fittings', metalness: 0.7 }))).toBe('metal');
    expect(classOf(std({ name: 'chrome bolt', metalness: 0 }))).toBe('metal');
    expect(classOf(std({ name: 'xwing_cockpit_panels', metalness: 0.2 }))).toBe('paint');
    expect(classOf(std({ name: 'Rim', metalness: 0.19 }))).toBe('paint');
    // (a name that only says where a part is, a gun or an engine, is not a metal: they are painted)
    expect(classOf(std({ name: 'gun barrel', metalness: 0.3 }))).toBe('paint');
  });

  it('a metal map decides per texel, unless the file is read otherwise by name', () => {
    const solar = std({ name: 'solar', metalness: 1, metalnessMap: new THREE.Texture() });
    expect(classOf(solar)).toBe('mapped');
    expect(classOf(solar, { as: { solar: 'paint' } })).toBe('paint');
  });

  it('settles a half metal to paint or to metal, never between', () => {
    const panels = settle(std({ name: 'xwing_cockpit_panels', metalness: 0.2, roughness: 0.5 }));
    const fittings = settle(std({ name: 'xwing_fittings', metalness: 0.7, roughness: 0.35, color: 0xdbf2e6 }));
    expect(panels.metalness).toBe(0);
    expect(fittings.metalness).toBe(1);
    expect(fittings.roughness).toBe(0.35);
  });

  it('keeps roughness in its class where no map decides it', () => {
    expect(settle(std({ name: 'paint', roughness: 1 })).roughness).toBe(0.75);
    expect(settle(std({ name: 'paint', roughness: 0.1 })).roughness).toBe(0.35);
    expect(settle(std({ name: 'paint', roughness: 1 }), { paint: [0.42, 0.6] }).roughness).toBe(0.6);
    expect(settle(std({ name: 'steel', metalness: 1, roughness: 0.9 })).roughness).toBe(0.45);
    expect(settle(std({ name: 'paint', roughness: 0.9, roughnessMap: new THREE.Texture() })).roughness).toBe(0.9);
  });

  it('makes glass smooth and not metal, with a map or without', () => {
    const window = settle(std({ name: 'Windows_Shader1', metalness: 0.19, roughness: 0.42 }));
    expect(window.metalness).toBe(0);
    expect(window.roughness).toBe(0.05);
    const mapped = settle(std({ name: 'RV_Glass', metalness: 1, roughness: 1, metalnessMap: new THREE.Texture(), roughnessMap: new THREE.Texture() }));
    expect(mapped.metalness).toBe(0); // (the map times 0)
    expect(mapped.roughness).toBe(0.05); // (the map times 0.05: never rougher than 0.05)
  });

  it('reads a metal map as paint where the file is read so (a solar panel is a dielectric)', () => {
    const solar = settle(std({ name: 'solar', metalness: 1, roughness: 1, metalnessMap: new THREE.Texture(), roughnessMap: new THREE.Texture() }), { as: { solar: 'paint' } });
    expect(solar.metalness).toBe(0);
    expect(solar.roughness).toBe(1); // (its map's own roughness)
    const hull = settle(std({ name: 'hull', metalness: 1, metalnessMap: new THREE.Texture() }), { as: { solar: 'paint' } });
    expect(hull.metalness).toBe(1); // (mapped: its texels decide)
  });

  it('lifts paint darker than black paint to it, keeping its hue', () => {
    const trim = settle(std({ name: 'trim', color: 0x000000 }));
    expect(luma(trim.color)).toBeCloseTo(0.04, 5);
    const blue = settle(std({ name: 'plastic_blue', color: new THREE.Color(0.0001, 0.0005, 0.004) }));
    expect(luma(blue.color)).toBeCloseTo(0.04, 5);
    expect(blue.color.b).toBeGreaterThan(blue.color.g);
    const grey = settle(std({ name: 'paint', color: new THREE.Color(0.3, 0.3, 0.3) }));
    expect(grey.color.r).toBeCloseTo(0.3, 6);
    // (a colour map carries the albedo: the factor is left)
    const mapped = settle(std({ name: 'paint', color: 0x000000, map: new THREE.Texture() }));
    expect(mapped.color.r).toBe(0);
  });

  it('lifts a metal darker than any metal to the darkest one', () => {
    const dark = settle(std({ name: 'steel', metalness: 1, color: new THREE.Color(0.05, 0.05, 0.05) }));
    expect(luma(dark.color)).toBeCloseTo(0.15, 5);
  });

  it('puts the scene’s own sky in every surface but a light’s', () => {
    expect(settle(std({ name: 'paint', envMapIntensity: 1.3 })).envMapIntensity).toBe(1);
    const lamp = std({ name: 'Drive', emissive: 0xffffff, emissiveMap: new THREE.Texture(), envMapIntensity: 0.4, metalness: 0.19, roughness: 0.65 });
    settle(lamp);
    expect([lamp.envMapIntensity, lamp.metalness, lamp.roughness]).toEqual([0.4, 0.19, 0.65]);
  });

  it('says when it changed a shader’s inputs, and survives nothing', () => {
    expect(settle(null)).toBe(null);
    const m = std({ name: 'paint', metalness: 0, roughness: 0.5 });
    const v = m.version;
    settle(m);
    expect(m.version).toBe(v); // (numbers only: no new shader)
  });
});
