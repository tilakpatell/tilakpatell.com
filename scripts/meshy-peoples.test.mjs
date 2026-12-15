// meshy-peoples.mjs: what Meshy is asked for each people, what it costs, the
// budget it never passes, the pieces' fit and the serpent's chain.
import { describe, expect, it } from 'vitest';
import { BUDGET, MAX_BYTES, PLANS, SHIPS, RIG_TRIS, afford, remeshBody, bodyBody, castMask, chainWeights, clipsBody, costOf, credit, fitPiece, nearest, pieceBody, rigBody, shipBody } from './meshy-peoples.mjs';
import { credits, problems } from './lib/meshy-spec.mjs';

const NAMED = /\b(star wars|trek|marvel|halo|xenomorph|warhammer|tyranid|zerg|protoss|covenant|klingon|wookiee)\b/i;

describe('the peoples asked of Meshy', () => {
  it('has five body plans: a biped and its heavy on one rig, a quadruped hunter, a floater, a swarm and a serpent', () => {
    expect(Object.keys(PLANS)).toEqual(['biped', 'quadruped', 'floater', 'swarm', 'serpent']);
    expect(PLANS.biped.rig).toBe('biped');
    expect(PLANS.quadruped.rig).toBe('quadruped');
    expect(PLANS.floater.rig).toBe(null);
    expect(PLANS.swarm.rig).toBe(null);
    // (Meshy rigs two legs and four; a serpent's bones are a chain made here)
    expect(PLANS.serpent.rig).toBe('chain');
    expect(Object.keys(SHIPS)).toEqual(Object.keys(PLANS));
  });

  it.each(Object.keys(PLANS))('%s is asked in one call, painted, in words that name no film or game', (plan) => {
    const b = bodyBody(plan);
    // (Meshy's `mode` stops working on 15 March 2027; `meshy-7` stops making shapes on 31 December 2026)
    expect(b).not.toHaveProperty('mode');
    expect(b.ai_model).not.toBe('meshy-7');
    // (the floor every Meshy job keeps: scripts/lib/meshy-spec.mjs)
    expect(problems(b)).toEqual([]);
    expect(problems(shipBody(plan))).toEqual([]);
    expect(b).toMatchObject({ ai_model: 'meshy-7.5', should_texture: true, texture_model: 'meshy-7', enable_pbr: true, texture_resolution: '4k', should_remesh: false, target_formats: ['glb'] });
    expect(b.prompt.length).toBeLessThanOrEqual(800);
    expect(b.prompt).not.toMatch(NAMED);
    expect(shipBody(plan).prompt).not.toMatch(NAMED);
    expect(shipBody(plan)).not.toHaveProperty('mode');
  });

  it('asks the two that are rigged for the pose the rigger reads, and nothing else for one', () => {
    expect(bodyBody('biped').pose_mode).toBe('a-pose');
    expect(bodyBody('quadruped').pose_mode).toBeUndefined();
    expect(bodyBody('floater').pose_mode).toBeUndefined();
  });

  it('remeshes a body Meshy rigs under its rigging limit first, and only those', () => {
    // (the mesh as made at the 4K geometry pass is millions of triangles; Meshy rigs 380,000 at most)
    expect(RIG_TRIS).toBeLessThanOrEqual(300000);
    expect(remeshBody('biped', 'b1')).toEqual({ input_task_id: 'b1', target_polycount: RIG_TRIS, topology: 'triangle', target_formats: ['glb'] });
    expect(remeshBody('quadruped', 'q1').input_task_id).toBe('q1');
    expect(() => remeshBody('floater', 'f1')).toThrow(/not rigged/);
  });

  it('rigs the biped on the 24-bone skeleton the clip library plays, not v2’s default', () => {
    expect(rigBody('biped', 't1')).toEqual({ input_task_id: 't1', animation_type: 'biped', skeleton_template: 'meshyrig', height_meters: PLANS.biped.height });
    // (skeleton_template is refused with a quadruped)
    expect(rigBody('quadruped', 't2')).toEqual({ input_task_id: 't2', animation_type: 'quadruped', height_meters: PLANS.quadruped.height });
    expect(() => rigBody('floater', 't3')).toThrow(/not rigged/);
  });

  it('asks the hunter’s clips of the library’s four-legged set by number', () => {
    const b = clipsBody('quadruped', 'r1');
    expect(b.rig_task_id).toBe('r1');
    expect(b.action_ids.length).toBeLessThanOrEqual(10);
    expect(new Set(b.action_ids).size).toBe(b.action_ids.length);
    expect(Object.keys(PLANS.quadruped.clips)).toEqual(expect.arrayContaining(['idle', 'walk', 'run', 'die']));
    // (the biped plays the clip library: it asks for none of its own)
    expect(clipsBody('biped', 'r1')).toBe(null);
  });

  it('asks each armour piece alone, with no body in it', () => {
    for (const [name, x] of Object.entries(PLANS.biped.pieces)) {
      // (the right pauldron is the left's, mirrored)
      if (x.from) {
        expect(PLANS.biped.pieces[x.from].prompt).toBeTruthy();
        continue;
      }
      const b = pieceBody('biped', name);
      expect(b.prompt).toMatch(/no body|nobody|on its own/i);
      expect(b).not.toHaveProperty('mode');
    }
  });
});

describe('what it costs, and the budget', () => {
  it('prices each step as Meshy’s page does', () => {
    expect(costOf('body', 'biped')).toBe(credits());
    expect(costOf('body', 'swarm')).toBe(credits());
    expect(costOf('ship', 'biped')).toBe(credits());
    expect(costOf('pieces', 'biped')).toBe(3 * credits());
    expect(costOf('check', 'biped')).toBe(1);
    expect(costOf('rig', 'biped')).toBe(5);
    expect(costOf('clips', 'quadruped')).toBe(3 * Object.keys(PLANS.quadruped.clips).length);
    expect(costOf('clips', 'biped')).toBe(0);
  });

  it('lets a step run only while what is spent and what it costs stay inside the budget', () => {
    expect(BUDGET).toBe(600);
    expect(afford({ start: 700, balance: 700, cost: 30 })).toEqual({ ok: true, spent: 0, left: 600 });
    expect(afford({ start: 700, balance: 130, cost: 30 }).ok).toBe(true);
    expect(afford({ start: 700, balance: 110, cost: 30 })).toMatchObject({ ok: false, spent: 590, left: 10 });
    // (the balance itself is a floor too: a step can't spend what the account hasn't)
    expect(afford({ start: 20, balance: 20, cost: 30 }).ok).toBe(false);
    // (no start written yet: nothing is spent)
    expect(afford({ start: undefined, balance: 50, cost: 30 }).ok).toBe(true);
  });

  it('holds every file to 1.5 MB', () => {
    expect(MAX_BYTES).toBe(1.5 * 1024 * 1024);
  });

  it('credits Meshy and the site owner, with the script that made it', () => {
    const c = credit('biped');
    expect(c.source).toBe('https://www.meshy.ai');
    expect(c.authors).toEqual(['Tilak Patel, with Meshy AI']);
    expect(c.name).toMatch(/scripts\/meshy-peoples\.mjs/);
  });
});

describe('a piece fitted to its bone', () => {
  it('is scaled to cover the part’s box, padded, and centred on it', () => {
    const part = { min: [-0.1, 1.5, -0.1], max: [0.1, 1.8, 0.12] };
    const piece = { min: [-1, -1, -1], max: [1, 1, 1] };
    const { scale, offset } = fitPiece(part, piece, { pad: 1.1 });
    // (the part's widest side, padded, over the piece's)
    expect(scale).toBeCloseTo((0.3 * 1.1) / 2);
    expect(offset[1]).toBeCloseTo(1.65);
    expect(offset[2]).toBeCloseTo(0.01);
  });
});

describe('the serpent’s chain', () => {
  it('weighs each point to the two joints either side of it, the weights summing to one', () => {
    expect(chainWeights(0, 0, 10, 11)).toEqual([0, 1, 1, 0]);
    expect(chainWeights(10, 0, 10, 11)).toEqual([10, 10, 1, 0]);
    const [a, b, wa, wb] = chainWeights(2.25, 0, 10, 11);
    expect([a, b]).toEqual([2, 3]);
    expect(wa).toBeCloseTo(0.75);
    expect(wb).toBeCloseTo(0.25);
    expect(wa + wb).toBeCloseTo(1);
    // (outside the length: the end joint alone)
    expect(chainWeights(-3, 0, 10, 11)).toEqual([0, 1, 1, 0]);
  });
});

describe('the tint mask', () => {
  it('finds a body’s three colours, most of the skin first, and each texel’s nearest', () => {
    const skin = [120, 140, 90];
    const strap = [40, 30, 20];
    const glow = [240, 60, 40];
    const texels = [...Array(60).fill(skin), ...Array(30).fill(strap), ...Array(10).fill(glow)];
    const centres = castMask(texels, { seed: 3 });
    expect(centres).toHaveLength(3);
    expect(centres[0]).toEqual(skin);
    expect(centres[1]).toEqual(strap);
    expect(centres[2]).toEqual(glow);
    expect(nearest([235, 70, 50], centres)).toBe(2);
    expect(nearest([118, 145, 88], centres)).toBe(0);
  });

  it('is the same for the same texture every time', () => {
    const texels = Array.from({ length: 200 }, (_, i) => [(i * 37) % 256, (i * 91) % 256, (i * 13) % 256]);
    expect(castMask(texels, { seed: 1 })).toEqual(castMask(texels, { seed: 1 }));
  });
});

describe('the swarm far off', () => {
  it('has a far cut at its plan’s 700 triangles, and the close one is the swarm the simplifier could keep', async () => {
    const { farCut } = await import('./meshy-peoples-fetch.mjs');
    expect(PLANS.swarm.far).toBe(700);
    expect(PLANS.swarm.tris).toBeGreaterThan(PLANS.swarm.far);
    const { tris } = await farCut('public/models/universe/peoples/swarm.glb', null, PLANS.swarm.far);
    expect(tris).toBeLessThanOrEqual(700);
    expect(tris).toBeGreaterThan(350);
  }, 60000);
});

describe('a clip under the model’s level armature', () => {
  it('bakes a turned armature into its root’s keys and place, and leaves the armature level', async () => {
    const { Document } = await import('@gltf-transform/core');
    const { levelArmature } = await import('./meshy-peoples-fetch.mjs');
    const doc = new Document();
    const buf = doc.createBuffer();
    const h = Math.SQRT1_2;
    const root = doc.createNode('root').setRotation([-h, 0, 0, h]).setTranslation([0, -0.1, -0.3]);
    const arm = doc.createNode('armature').setRotation([h, 0, 0, h]).addChild(root);
    doc.createScene().addChild(arm);
    doc.createSkin().addJoint(root);
    const times = doc.createAccessor().setType('SCALAR').setBuffer(buf).setArray(new Float32Array([0]));
    const keys = doc.createAccessor().setType('VEC4').setBuffer(buf).setArray(new Float32Array([-h, 0, 0, h]));
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(keys);
    doc.createAnimation('walk').addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(root).setTargetPath('rotation').setSampler(sampler));
    expect(levelArmature(doc)).toBe(1);
    expect(arm.getRotation()).toEqual([0, 0, 0, 1]);
    const key = [...doc.getRoot().listAnimations()[0].listChannels()[0].getSampler().getOutput().getArray()];
    key.forEach((v, i) => expect(v).toBeCloseTo([0, 0, 0, 1][i], 5));
    root.getRotation().forEach((v, i) => expect(v).toBeCloseTo([0, 0, 0, 1][i], 5));
    // (the root's place turned with it: (0, −0.1, −0.3) about x by 90° is (0, 0.3, −0.1))
    root.getTranslation().forEach((v, i) => expect(v).toBeCloseTo([0, 0.3, -0.1][i], 5));
  });
});
