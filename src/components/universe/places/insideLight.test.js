import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ENV_SIZE, INDOORS, indoorLights, indoorRoom, shedEnv, wearEnv } from './insideLight';

describe('a hangar’s light', () => {
  it('keys from the roof, fills from one side in the station’s colour, and keeps the ambient under both', () => {
    const l = indoorLights('#ff4400');
    expect(l.key.dir.y).toBeGreaterThan(0.9);
    expect(l.key.dir.length()).toBeCloseTo(1);
    expect(l.fill.dir.y).toBeLessThan(0.5);
    // (the station's colour, lifted toward white: its red still the most of it)
    expect(l.fill.colour.r).toBeGreaterThan(l.fill.colour.b);
    expect(l.fill.colour.b).toBeGreaterThan(0);
    expect(l.ambient.intensity).toBeLessThan(l.fill.intensity);
    expect(l.fill.intensity).toBeLessThan(l.key.intensity);
    expect(l.key.intensity).toBe(INDOORS.key.intensity);
  });

  it('catches the ship’s edges from the fill’s way, in the station’s colour', () => {
    const l = indoorLights('#33ccff');
    expect(l.rim.dir.dot(l.fill.dir)).toBeCloseTo(1);
    expect(l.rim.colour.b).toBeGreaterThan(l.rim.colour.r);
    expect(l.rim.key).toBe(l.key.colour);
  });

  it('builds the reflections’ room: a roof of strips brighter than white, the walls banded in the station’s colour', () => {
    const room = indoorRoom('#00ff00');
    const strips = room.scene.getObjectByName('room-strips');
    const bands = room.scene.getObjectByName('room-bands');
    expect(strips.material.color.r).toBeGreaterThan(1);
    expect(bands.material.color.g).toBeGreaterThan(bands.material.color.r);
    // (a few draws: the hall, the strips, the bands and the mouth)
    expect(room.scene.children.length).toBe(4);
    // (the eye inside the hall)
    const hall = new THREE.Box3().setFromObject(room.scene.getObjectByName('room-hall'));
    expect(hall.containsPoint(new THREE.Vector3(0, 2, 0))).toBe(true);
    room.dispose();
    expect(ENV_SIZE).toBe(256); // (the space's own: spaceEnvironment.js's fromScene)
  });

  it('has a hangar’s PBR materials wear its reflections, not its lights’, and gives each back what it wore', () => {
    const root = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial();
    const glass = new THREE.MeshPhysicalMaterial();
    const lamp = new THREE.MeshBasicMaterial();
    const sky = new THREE.Texture(); // (a ship's own, the map's live sky cube)
    const own = new THREE.MeshStandardMaterial({ envMap: sky });
    for (const m of [steel, [glass, lamp], own]) root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
    const hangar = new THREE.Texture();
    const worn = new Map();
    wearEnv([root, null], hangar, worn);
    expect(steel.envMap).toBe(hangar);
    expect(glass.envMap).toBe(hangar);
    expect(lamp.envMap).toBe(null); // (a light reflects nothing)
    expect(own.envMap).toBe(hangar); // (indoors it reflects the hangar, not the sky)
    wearEnv([root], hangar, worn); // (worn again: what it wore before is still the sky)
    shedEnv(worn, hangar);
    expect(own.envMap).toBe(sky);
    expect(steel.envMap).toBe(null);
    expect(glass.envMap).toBe(null);
    expect(worn.size).toBe(0);
  });
});
