import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { STROKES, createFootStrokes } from './footStrokes';
import { MESHY_NAMES, SOURCES, SOURCE_PARENT, SOURCE_REST, STROKE_BONES, parseStrokes, sampleLocal } from '../../lib/three/strokes';

const bin = () => {
  const b = readFileSync('public/models/duel/strokes-duelist.bin');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
// a figure on the Meshy rig, its animator a record of what it is handed and asked to play
function figure(rest = SOURCE_REST, { tree = false } = {}) {
  const bones = {};
  for (const b of STROKE_BONES) {
    const bone = new THREE.Bone();
    bone.name = MESHY_NAMES[b];
    bone.quaternion.set(...rest[b]).normalize();
    bones[bone.name] = bone;
    // (with its tree: each bone under its parent, as a rig stands)
    if (tree && SOURCE_PARENT[b]) bones[MESHY_NAMES[SOURCE_PARENT[b]]].add(bone);
  }
  bones.Hips.position.set(0, 95, 0); // (a rig in centimetres)
  const added = {};
  return { bones, anim: { add: (n, c) => ((added[n] = c), true), actions: {} }, play: vi.fn(), added };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the game’s strokes, swung', () => {
  it('fetches them the first time, then plays one after another on the upper body', async () => {
    const fetch = vi.fn(async () => bin());
    const s = createFootStrokes({ fetch });
    const fig = figure();
    expect(s.swing(fig)).toBe(0); // (asked for: the cut drawn in code this time)
    await settle();
    await settle();
    expect(fetch).toHaveBeenCalledWith('/models/duel/strokes-duelist.bin');
    expect(Object.keys(fig.added)).toEqual(STROKES.map((n) => `stroke.${n}`));
    expect(s.ready(fig)).toBe(true);
    for (let i = 0; i < STROKES.length + 1; i++) expect(s.swing(fig)).toBeGreaterThan(0.5); // (each its stroke's seconds)
    expect(fig.play.mock.calls.map(([n]) => n)).toEqual([...STROKES, STROKES[0]].map((n) => `stroke.${n}`));
    expect(fig.play.mock.calls[0][1]).toEqual({ layer: 'upper', fade: 0.06 });
    // (the hips move in the rig's own units: centimetres here)
    const hips = fig.added['stroke.Thrust_Slash'].tracks.find((t) => t.name === 'Hips.position');
    expect(Math.max(...hips.values.filter((_, i) => i % 3 === 1))).toBeGreaterThan(50);
  });
  it('moves the duelist’s set from the duelist’s own rest: on a rig that stands as it does, the strokes as recorded', async () => {
    const s = createFootStrokes({ fetch: async () => bin() });
    const fig = figure(SOURCES.duelist.rest, { tree: true });
    s.swing(fig);
    await settle();
    await settle();
    const clip = fig.added['stroke.Left_Slash'];
    const strokes = parseStrokes(bin());
    const local = sampleLocal(strokes, strokes.clips.Left_Slash, 30);
    for (const [i, b] of STROKE_BONES.entries()) {
      const v = clip.tracks.find((t) => t.name === `${MESHY_NAMES[b]}.quaternion`).values;
      const got = new THREE.Quaternion().fromArray(v, 30 * 4);
      expect(got.angleTo(new THREE.Quaternion(local[i * 4], local[i * 4 + 1], local[i * 4 + 2], local[i * 4 + 3])), b).toBeLessThan(0.02);
    }
  });
  it('gives Vader his own set, and a figure off the rig none', async () => {
    const fetch = vi.fn(async () => bin());
    const s = createFootStrokes({ fetch });
    s.swing(figure(), 'vader');
    await settle();
    expect(fetch).toHaveBeenCalledWith('/models/duel/strokes-vader.bin');
    const off = { bones: { Hips: new THREE.Bone() }, anim: { add: vi.fn() }, play: vi.fn() };
    s.swing(off);
    await settle();
    await settle();
    expect(s.swing(off)).toBe(0);
    expect(off.anim.add).not.toHaveBeenCalled();
  });
  it('says so, loudly, when the strokes do not arrive', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = createFootStrokes({ fetch: async () => Promise.reject(new Error('404')) });
    const fig = figure();
    s.swing(fig);
    await settle();
    await settle();
    expect(s.swing(fig)).toBe(0);
    expect(err).toHaveBeenCalledWith(expect.stringContaining('the strokes did not arrive'));
    err.mockRestore();
  });
});
