import { describe, expect, it } from 'vitest';
import { UNITS, bakeSheet, lightRow } from './room-bake.mjs';

const light = (o) => ({ name: '', visible: true, intensity: 1, color: { r: 1, g: 1, b: 1 }, position: { x: 0, y: 0, z: 0 }, castShadow: false, ...o });

describe("a room's lights as the baker reads them", () => {
  it('writes a point light with its place, colour, strength in candela and its reach', () => {
    const row = lightRow(light({ isPointLight: true, type: 'PointLight', name: 'roof bank 3', intensity: 12.5, color: { r: 0.9, g: 0.85, b: 0.8 }, position: { x: 1.23456, y: 3.1, z: -4 }, distance: 9, decay: 2 }));
    expect(row).toEqual({ kind: 'point', name: 'roof bank 3', at: [1.235, 3.1, -4], colour: [0.9, 0.85, 0.8], strength: 12.5, unit: UNITS.point, reach: 9, decay: 2, shadow: false, bake: true });
  });

  it('writes an area light with its size and the way it faces, in nits', () => {
    const row = lightRow(light({ isRectAreaLight: true, type: 'RectAreaLight', intensity: 40, width: 1.2, height: 0.3, position: { x: 0, y: 3, z: 0 }, facing: [0, -1, 0] }));
    expect(row.kind).toBe('area');
    expect(row.unit).toBe(UNITS.area);
    expect(row.size).toEqual([1.2, 0.3]);
    expect(row.facing).toEqual([0, -1, 0]);
  });

  it('writes a spot light with its cone and the way it points', () => {
    const row = lightRow(light({ isSpotLight: true, type: 'SpotLight', intensity: 80, angle: 0.5, penumbra: 0.3, distance: 0, decay: 2, facing: [0, -0.6, -0.8] }));
    expect(row).toMatchObject({ kind: 'spot', unit: UNITS.spot, cone: 0.5, penumbra: 0.3, facing: [0, -0.6, -0.8], reach: 0 });
  });

  it("bakes a room's own fittings, and marks the star's light through its glass live: it turns with the ship", () => {
    expect(lightRow(light({ isPointLight: true, type: 'PointLight', intensity: 3 })).bake).toBe(true);
    expect(lightRow(light({ isRectAreaLight: true, type: 'RectAreaLight', intensity: 4, width: 1, height: 1 })).bake).toBe(true);
    const sun = lightRow(light({ isDirectionalLight: true, type: 'DirectionalLight', intensity: 2, facing: [0.3, -0.2, 0.9] }));
    expect(sun).toMatchObject({ kind: 'sun', unit: UNITS.sun, bake: false });
  });

  it('leaves out a light that gives nothing, is switched off or is not a light it knows', () => {
    expect(lightRow(light({ isPointLight: true, type: 'PointLight', intensity: 0 }))).toBeNull();
    expect(lightRow(light({ isPointLight: true, type: 'PointLight', visible: false }))).toBeNull();
    expect(lightRow(light({ isAmbientLight: true, type: 'AmbientLight' }))).toBeNull();
    expect(lightRow(null)).toBeNull();
  });

  it("gathers a room's sheet: its frame, its units, its lights by name and its fittings as the room lists them", () => {
    const sheet = bakeSheet({
      room: 'bridge',
      bounds: [-7.67, 7.67, -7.86, 8.05],
      lights: [light({ isPointLight: true, type: 'PointLight', name: 'b' }), light({ isPointLight: true, type: 'PointLight', name: 'a' }), light({ isAmbientLight: true, type: 'AmbientLight' })],
      fixtures: [{ kind: 'bank', at: [0, 3, 0] }],
      geometry: 'bridge.glb',
    });
    expect(sheet.room).toBe('bridge');
    expect(sheet.frame).toMatch(/metres/);
    expect(sheet.units).toEqual(UNITS);
    expect(sheet.lights.map((l) => l.name)).toEqual(['a', 'b']);
    expect(sheet.fixtures).toEqual([{ kind: 'bank', at: [0, 3, 0] }]);
    expect(sheet.walked).toEqual({ x: [-7.67, 7.67], z: [-7.86, 8.05] });
    expect(sheet.geometry).toBe('bridge.glb');
  });
});
