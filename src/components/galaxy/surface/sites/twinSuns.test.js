import { describe, expect, it } from 'vitest';
import { gameSite } from '../../../../lib/three/gameLight';
import tatooine from '../../../../data/bf2017/light/tatooine.json';
import { SITES } from './desert';
import { systemById } from '../../systems';

// Tatooine's two suns on the ground, as in space: the game's record moves the
// first, and the second keeps its place beside it (gameLight.js's carried)
const dir = ({ az, el }) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
const angle = (a, b) => Math.acos(Math.min(1, dir(a).reduce((t, v, i) => t + v * dir(b)[i], 0)));

describe('Tatooine’s twin suns on the ground', () => {
  const site = SITES.tatooine;
  const [a, b] = site.sky.suns;

  it('are two, close together, as in space', () => {
    expect(site.sky.suns).toHaveLength(2);
    const [s0, s1] = systemById('tatooine').suns;
    const space = Math.acos(s0.dir.reduce((t, v, i) => t + (v * s1.dir[i]) / Math.hypot(...s0.dir) / Math.hypot(...s1.dir), 0));
    expect(Math.abs(angle(a, b) - space)).toBeLessThan(0.05);
  });

  it('stay together under the game’s light', () => {
    const s = gameSite(site, tatooine, 'clear');
    expect(s.sky.suns).toHaveLength(2);
    expect(s.sky.suns[0].az).not.toBe(a.az);
    expect(angle(s.sky.suns[0], s.sky.suns[1])).toBeCloseTo(angle(a, b), 2);
    expect(s.sky.suns[1].color).toBe(b.color);
    expect(s.sky.suns[1].size).toBe(b.size);
  });
});

