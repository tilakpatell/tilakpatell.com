// peoples-packs.mjs: which pack model stands for which people, and its credit.
import { describe, expect, it } from 'vitest';
import { PACK, packCredit } from './peoples-packs.mjs';
import { PLANS } from './meshy-peoples.mjs';

describe('the peoples from a CC0 pack', () => {
  it('covers only the body plans the kit has, the hunter and the serpent left to Meshy', () => {
    for (const plan of Object.keys(PACK)) expect(PLANS[plan], plan).toBeTruthy();
    expect(Object.keys(PACK).filter((p) => PACK[p].body)).toEqual(['biped', 'floater', 'swarm']);
    expect(PACK.quadruped.body).toBeUndefined();
    expect(PACK.serpent).toBeUndefined();
  });

  it('names the clips each body plays from its own file, a walk or an idle among them', () => {
    for (const p of ['biped', 'floater', 'swarm']) expect(PACK[p].body.clips.idle).toBeTruthy();
    expect(PACK.biped.body.clips.walk).toBe('Walk');
  });

  it('credits Quaternius, CC0, by the model’s own name', () => {
    expect(packCredit('Characters/GLTF/Enemy_Large.gltf')).toMatchObject({ id: 'Enemy_Large', authors: ['Quaternius'], license: 'CC0 1.0' });
  });
});
