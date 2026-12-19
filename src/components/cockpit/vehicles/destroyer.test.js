import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EYE, aim, isPane } from './destroyer';
import { vehicleById } from '../vehicles';
import { DESTROYER_CREW } from '../../universe/crewsDestroyer';
import { PLANS } from '../timeline';
import { GRADE } from '../grade';

describe('the Star Destroyer seat', () => {
  it('is the fifth ride, flying the map’s destroyer, with a plan and a grade of its own', () => {
    const v = vehicleById('destroyer');
    expect(v.ship).toBe('destroyer');
    expect(PLANS.destroyer.cruise).toBeGreaterThan(PLANS.destroyer.spool);
    expect(PLANS.destroyer.cruise).toBeLessThan(PLANS.destroyer.peak);
    expect(PLANS.destroyer.end - PLANS.destroyer.peak).toBeLessThanOrEqual(500);
    expect(GRADE.destroyer.tone).toBe('neutral');
  });

  it('says only the crew’s own launch lines, word for word', () => {
    const v = vehicleById('destroyer');
    const own = DESTROYER_CREW.launch.map(([who, text]) => `${who}:${text}`);
    for (const [who, text] of [...v.lines.board, ...v.lines.launch]) expect(own).toContain(`${who}:${text}`);
  });

  it('stands at the glass, inside the room, eye high', () => {
    expect(EYE[1]).toBeGreaterThan(1.5);
    expect(EYE[2]).toBeLessThan(-5);
    expect(EYE[2]).toBeGreaterThan(-7.9);
  });

  it('hides only the room’s painted panes of space', () => {
    const pane = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: { uStanding: { value: 1 } } }), 1);
    const glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial(), 1);
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({ uniforms: { uStanding: { value: 1 } } }));
    expect(isPane(pane)).toBe(true);
    expect(isPane(glass)).toBe(false);
    expect(isPane(plain)).toBe(false);
  });

  it('delivers a heavy-ship pitch kick at SNAP (2150 ms) that settles over ~450 ms', () => {
    expect(aim(0)).toEqual([0, 0]);
    expect(aim(2149)).toEqual([0, 0]);
    const [yaw, pitch] = aim(2220);
    expect(yaw).toBe(0);
    expect(pitch).toBeGreaterThan(0.01);
    expect(pitch).toBeLessThan(0.06);
    expect(aim(2600)).toEqual([0, 0]);
  });
});
