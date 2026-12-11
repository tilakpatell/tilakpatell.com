// The walker's camera on a world without a level pack is the one it had
// before the game's camera came (lane C of the fidelity design): follow()
// is byte for byte what it was, less the one line that hands a level's
// world to gameFollow, and that line only runs where `site.level` is set.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./scene.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const GUARD = '    if (gameCam && !riding && !state.zone) return gameFollow(dt, p, adsWant);\n';
// (sha-256 of follow() before lane C, from `function follow` to its closing
// brace; pinned again on 2026-12-06 for the one change made to it since, on
// purpose: inside a zone the room the camera keeps in is camRoom.js's, tested
// there, where it was the room you stand in: 3aa31b6e… before that)
const BEFORE = 'e90119b7cf23c8f71a9c143522a421caecd16f40770f97d59f3b0a74b7e62d04';

const followOf = (s) => {
  const a = s.indexOf('  function follow(dt) {');
  const b = s.indexOf('\n  }\n', a);
  return s.slice(a, b + 4);
};

describe('the surface camera without a level', () => {
  it('follow() keeps the original camera apart from its guard and controller aim', () => {
    const follow = followOf(src);
    expect(follow.split(GUARD)).toHaveLength(2);
    expect(follow.split('const adsWant = aiming() &&')).toHaveLength(2);
    expect(src).toContain('const aiming = () => state.ads || (state.pad.block && !me().saber);');
    const original = follow.replace(GUARD, '').replace('const adsWant = aiming() &&', 'const adsWant = state.ads &&');
    expect(createHash('sha256').update(original).digest('hex')).toBe(BEFORE);
  });

  it('the game camera exists only where the site has a level', () => {
    expect(src).toMatch(/const gameCam = site\.level \? \{/);
    // (nothing else in follow() reads it)
    expect(followOf(src).match(/gameCam/g)).toHaveLength(1);
  });
});
