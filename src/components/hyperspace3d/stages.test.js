import { describe, expect, it } from 'vitest';
import { freeWith } from './stages';

// a renderer as far as freeWith reads it: three's list of live programs, and a context that notes what's deleted
const fake = (programs, { lost = false } = {}) => {
  const deleted = [];
  return {
    deleted,
    info: { programs },
    getContext: () => ({ isContextLost: () => lost, deleteShader: (s) => deleted.push(s) }),
  };
};
const program = (n) => ({ vertexShader: `v${n}`, fragmentShader: `f${n}` });

describe('the stages of programs freed undrawn', () => {
  it('deletes both stages of each program the freeing let go, and of no other', () => {
    const [a, b, c] = [program(1), program(2), program(3)];
    const programs = [a, b, c];
    const renderer = fake(programs);
    let ran = 0;
    freeWith(renderer, () => {
      ran += 1;
      programs.splice(1, 1); // (three takes a program out of its list as its last material goes)
    });
    expect(ran).toBe(1);
    expect(renderer.deleted).toEqual(['v2', 'f2']);
  });

  it('deletes nothing where nothing was let go', () => {
    const renderer = fake([program(1)]);
    freeWith(renderer, () => {});
    expect(renderer.deleted).toEqual([]);
  });

  it('still frees, and deletes nothing, on a lost context or a renderer already gone', () => {
    const programs = [program(1)];
    const lost = fake(programs, { lost: true });
    let ran = 0;
    freeWith(lost, () => {
      ran += 1;
      programs.length = 0;
    });
    expect(lost.deleted).toEqual([]);
    // (three's list is null once the renderer is disposed)
    const gone = { info: { programs: null }, getContext: () => null };
    expect(() => freeWith(gone, () => (ran += 1))).not.toThrow();
    expect(ran).toBe(2);
  });

  it('skips a stage three never made', () => {
    const p = { vertexShader: 'v', fragmentShader: undefined };
    const programs = [p];
    const renderer = fake(programs);
    freeWith(renderer, () => programs.pop());
    expect(renderer.deleted).toEqual(['v']);
  });
});
