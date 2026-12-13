import { describe, expect, it } from 'vitest';
import { phaseRows } from './entry.mjs';

describe('the entry’s record, cut into its phases', () => {
  // (the work between two frames is the later one's: what it took to draw it)
  it('names each frame’s phase, sets the clip and the party’s second apart, and counts what ran in each', () => {
    const frames = [
      [100, 16, '', 0],
      [200, 100, 'count', 0],
      [260, 60, 'count', 0],
      [300, 40, 'boom', 0],
      [400, 100, 'slowmo', 1],
      [420, 20, 'slowmo', 0],
      [500, 80, 'reveal', 1],
      [600, 100, 'party', 1],
    ];
    const rec = {
      frames,
      tasks: [[150, 70], [270, 55]],
      gl: [[150, 'compile', 0], [150, 'link', 0], [290, 'texture', 2097152], [290, 'update', 1048576], [290, 'buffer', 1048576], [410, 'compile', 0]],
      commits: [210, 250, 590],
    };
    const rows = phaseRows(rec, { pressed: 90, reelAt: 380, partyAt: 590 });
    const by = Object.fromEntries(rows.map((r) => [r.phase, r]));
    expect(rows.map((r) => r.phase)).toEqual(['press', 'count', 'boom', 'slowmo', 'clip', 'reveal', 'party']);
    expect(by.count).toMatchObject({ frames: 2, longest: 100, over50: 2, tasks: 1, taskMs: 70, compiles: 1, links: 1, commits: 2 });
    expect(by.boom).toMatchObject({ textures: 1, textureMB: 2, updates: 1, updateMB: 1, buffers: 1, bufferMB: 1, tasks: 1 });
    // (a frame of the slow motion with the clip up is the clip's)
    expect(by.clip.frames).toBe(1);
    expect(by.slowmo.frames).toBe(1);
    expect(by.party.commits).toBe(1);
  });

  it('leaves out the phases it never saw', () => {
    expect(phaseRows({ frames: [[10, 10, 'count', 0]], tasks: [], gl: [], commits: [] }).map((r) => r.phase)).toEqual(['count']);
  });
});
