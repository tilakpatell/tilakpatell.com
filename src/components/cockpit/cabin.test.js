import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CABIN, cabinLight, pilotProbeLook, cabinEnvironment } from './cabin';

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('the cabin a cockpit reflects', () => {
  it('shows the sky through the glass ahead and the dark paint behind', () => {
    const glass = cabinLight([0, 0.8, -0.6]);
    const behind = cabinLight([0, 0, 1]);
    for (let i = 0; i < 3; i++) expect(glass[i]).toBeCloseTo(CABIN.sky[i], 3);
    for (let i = 0; i < 3; i++) expect(behind[i]).toBeCloseTo(CABIN.wall[i], 3);
  });

  it('is darker underfoot than overhead, and warm low in front where the consoles are', () => {
    expect(luma(cabinLight([0, -1, 0]))).toBeLessThan(luma(cabinLight([0, 1, 0.4])));
    const front = cabinLight(CABIN.front.dir);
    expect(front[0]).toBeGreaterThan(front[2]);
    expect(luma(front)).toBeGreaterThan(luma(cabinLight([0, -0.45, 1])));
  });

  it('is dim everywhere without its lamps: nothing a polished lever catches burns', () => {
    for (let k = 0; k < 200; k++) {
      const a = (k / 200) * Math.PI * 2;
      const b = Math.acos(1 - (2 * ((k * 0.618) % 1)));
      const c = cabinLight([Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]);
      expect(Math.max(...c)).toBeLessThan(0.25);
    }
  });

  it('takes a look of its own over the default, part by part', () => {
    const red = cabinLight([0, 0, 1], { wall: [0.2, 0, 0] });
    expect(red[0]).toBeCloseTo(0.2, 3);
    expect(red[1]).toBeCloseTo(0, 3);
  });
});

describe('the probe at the pilot’s seat', () => {
  it('reflects a bright window, a dark canopy post and the unlit wall separately', () => {
    const look = pilotProbeLook('falcon');
    const port = cabinLight([-0.48, 0.25, -1], look);
    const post = cabinLight([0, 0.25, -1], look);
    expect(luma(port)).toBeGreaterThan(3 * luma(post));
    expect(luma(port)).toBeGreaterThan(5 * luma(cabinLight([0, 0, 1], look)));
  });

  it('tints the windows from the region while the painted wall and console keep their colour', () => {
    const clear = pilotProbeLook('xwing');
    const green = pilotProbeLook('xwing', { k: 1, colour: [0.13, 1, 0.22] });
    expect(cabinLight([0, 0.45, -1], green)[1]).toBeGreaterThan(cabinLight([0, 0.45, -1], clear)[1]);
    expect(cabinLight([0, 0, 1], green)).toEqual(cabinLight([0, 0, 1], clear));
    expect(green.glow).toEqual(clear.glow);
  });

  it('bakes active practicals relative to the seat and frees its render target', () => {
    const lamp = new THREE.PointLight(0xffc98a, 0.9);
    lamp.position.set(1, 2, 3);
    const look = pilotProbeLook('falcon', null, { practicals: [lamp, new THREE.PointLight(0xffffff, 0)] }, [1, 1, 3]);
    expect(look.lamps).toHaveLength(1);
    expect(look.lamps[0].dir).toEqual([0, 1, 0]);
    expect(look.lamps[0].colour[0]).toBeGreaterThan(look.lamps[0].colour[2]);
    const target = { texture: new THREE.Texture(), dispose: vi.fn() };
    const pmrem = { fromScene: vi.fn(() => target) };
    const texture = cabinEnvironment(pmrem, look);
    expect(pmrem.fromScene).toHaveBeenCalledTimes(1);
    texture.dispose();
    expect(target.dispose).toHaveBeenCalledOnce();
  });
});
