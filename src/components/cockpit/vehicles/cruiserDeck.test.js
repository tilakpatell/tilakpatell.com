import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { fitDome, flightDeck } from './cruiserDeck';

const example = () => {
  const scene = new Group();
  const plate = new MeshStandardMaterial({ color: 0x4f7366, map: new Texture(), roughness: 0.37 });
  for (const name of ['Hull_Silver', 'Cabin_Enamel', 'Yoke_LED', 'Shifter_Knob', 'Bubble']) {
    const part = new Mesh(new BoxGeometry(), plate);
    part.name = name;
    scene.add(part);
  }
  return { scene };
};

describe('the cruiser from the driver’s seat', () => {
  it('keeps the old cockpit available when the new file is missing or stale', () => {
    expect(flightDeck(null, MeshStandardMaterial)).toBeNull();
    expect(flightDeck({ scene: new Group() }, MeshStandardMaterial)).toBeNull();
  });

  it.each([MeshStandardMaterial, MeshStandardNodeMaterial])('keeps maps and fittings but leaves room for the live controls (%s)', (Standard) => {
    const gltf = example();
    const deck = flightDeck(gltf, Standard);
    const shell = deck.getObjectByName('Hull_Silver');
    const instrument = deck.getObjectByName('Cabin_Enamel');
    const original = gltf.scene.getObjectByName('Cabin_Enamel');
    expect(instrument.material).toBeInstanceOf(Standard);
    expect(instrument.material).toBe(shell.material);
    expect(instrument.material).not.toBe(original.material);
    expect(instrument.material.map).toBe(original.material.map);
    expect(instrument.material.roughness).toBe(0.37);
    expect(instrument.geometry).toBe(original.geometry);
    expect(instrument.userData.noInk).toBe(true);
    expect(gltf.scene.children).toHaveLength(5);
    for (const part of ['Yoke_LED', 'Shifter_Knob', 'Bubble']) expect(deck.getObjectByName(part)).toBeUndefined();
    const dome = new Group();
    fitDome(dome, deck);
    expect(dome.position.y).toBeCloseTo(0.915);
    expect(dome.scale.x).toBeCloseTo(1.0192);
  });
});
