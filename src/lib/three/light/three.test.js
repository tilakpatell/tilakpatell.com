import { describe, expect, it } from 'vitest';

// (three r186 handed attributeArray's array itself on as a storage buffer's count, and the clustered lights' index
// buffer had an array for one: every lit shader's build compared it with a number, seconds of a load, which
// ./three.js once mended. three r187 counts the buffer itself; this fails the day it does not, and the mend is due again.)
describe('a storage buffer’s count', () => {
  it('is a number, the buffer’s own, made from an array in either of three’s ways', async () => {
    const { attributeArray, instancedArray } = await import('three/tsl');
    for (const make of [attributeArray, instancedArray]) {
      const node = make(new Int32Array(64), 'ivec4');
      expect(typeof node.bufferCount).toBe('number');
      expect(node.bufferCount).toBe(16);
      expect(node.bufferCount).toBe(node.value.count);
    }
  });

  it('the clustered lights’ index buffer is made in one of them, on three’s own node', async () => {
    const { readFile } = await import('node:fs/promises');
    const src = await readFile(new URL('../../../../node_modules/three/examples/jsm/tsl/lighting/ClusteredLightsNode.js', import.meta.url), 'utf8');
    expect(src).toContain("const lightIndexes = instancedArray( new Int32Array( elements * 4 ), 'ivec4' )");
    expect(src).toContain('this._lightIndexes = lightIndexes;');
  });
});
