import { expect, it } from 'vitest';
import { reversalsAt } from './nebula-approach.mjs';

const f = (...v) => Uint8Array.from(v);

it('puts a pixel that jumps and comes straight back at the frame it jumped to', () => {
  const frames = [f(10, 10), f(40, 12), f(10, 14), f(10, 16)];
  expect(reversalsAt(frames, 12)).toEqual([0, 1, 0, 0]);
});

it('counts nothing for a pixel that changes one way, however fast, or by less than the threshold', () => {
  expect(reversalsAt([f(0), f(50), f(100), f(150)], 12)).toEqual([0, 0, 0, 0]);
  expect(reversalsAt([f(10), f(20), f(10), f(20)], 12)).toEqual([0, 0, 0, 0]);
});

it('gives nothing back for fewer than three frames', () => {
  expect(reversalsAt([f(0), f(99)], 12)).toEqual([0, 0]);
});
