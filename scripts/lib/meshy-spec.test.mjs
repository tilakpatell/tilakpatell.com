import { describe, expect, it } from 'vitest';
import { DEFAULTS, MODEL, credits, modelBody, problems, retextureBody } from './meshy-spec.mjs';

describe('the Meshy settings every generation takes', () => {
  it('defaults to the newest model, the mesh as generated, PBR maps at 4K', () => {
    const b = modelBody({ image_url: 'data:x', target: 50000 });
    expect(b).toMatchObject({ ai_model: 'meshy-7.5', texture_model: 'meshy-7', enable_pbr: true, texture_resolution: '4k', should_remesh: false, geometry_resolution: '4k', should_texture: true });
    expect(MODEL).toBe('meshy-7.5');
    expect(problems(DEFAULTS)).toEqual([]);
  });
  it('gives a thing seen close 8K maps, and 4K where it has lights of its own (8K has no emission map)', () => {
    expect(modelBody({ prompt: 'a ship', close: true }).texture_resolution).toBe('8k');
    expect(modelBody({ prompt: 'a ship', close: true, glow: true }).texture_resolution).toBe('4k');
  });
  it('refuses the lighter and older models and the Smart Topology ones', () => {
    for (const ai_model of ['meshy-6-lite', 'meshy-n1', 'meshy-6', 'meshy-5', 'meshy-t2', 'meshy-t2.5', 'meshy-t3-preview']) {
      expect(() => modelBody({ prompt: 'x', ai_model })).toThrow(/refused/);
    }
    expect(() => modelBody({ prompt: 'x', model_type: 'smart-topology' })).toThrow(/Smart Topology/);
    expect(modelBody({ prompt: 'x', ai_model: 'latest' }).ai_model).toBe('latest');
  });
  it('refuses PBR off, textures under 4K, another texture model and the low-poly output', () => {
    expect(() => modelBody({ prompt: 'x', enable_pbr: false })).toThrow(/enable_pbr/);
    expect(() => modelBody({ prompt: 'x', texture_resolution: '2k' })).toThrow(/4k at the least/);
    expect(() => modelBody({ prompt: 'x', texture_model: 'meshy-6-lite' })).toThrow(/texture_model/);
    expect(() => modelBody({ prompt: 'x', add_low_poly: true })).toThrow(/low-poly/);
    expect(() => modelBody({ prompt: 'x', should_texture: false })).toThrow(/textured/);
  });
  it('refuses a remesh under the census target or over Meshy’s ceiling', () => {
    expect(() => modelBody({ prompt: 'x', should_remesh: true, target_polycount: 30000, target: 50000 })).toThrow(/under the census target of 50000/);
    expect(() => modelBody({ prompt: 'x', should_remesh: true, target: 50000 })).toThrow(/30000/);
    expect(() => modelBody({ prompt: 'x', should_remesh: true, target_polycount: 400000 })).toThrow(/over Meshy/);
    expect(modelBody({ prompt: 'x', should_remesh: true, target_polycount: 200000, target: 200000 }).target_polycount).toBe(200000);
  });
  it('needs something to make the model from', () => {
    expect(() => modelBody({})).toThrow(/image_url/);
    expect(() => retextureBody({})).toThrow(/input_task_id/);
  });
  it('retextures with the same texture rules', () => {
    expect(retextureBody({ input_task_id: 't' })).toMatchObject({ texture_model: 'meshy-7', enable_pbr: true, texture_resolution: '4k', enable_original_uv: true });
    expect(() => retextureBody({ input_task_id: 't', texture_resolution: '2k' })).toThrow(/4k/);
    expect(() => retextureBody({ input_task_id: 't', enable_pbr: false })).toThrow(/enable_pbr/);
  });
  it('prices a job from the pricing page', () => {
    expect(credits()).toBe(35); // 4K maps 30, ultra geometry 5
    expect(credits({ close: true, rig: true, actions: 2 })).toBe(51); // 35 + 5 + 5 + 6
    expect(credits({ retexture: true })).toBe(10);
    expect(credits({ retexture: true, close: true })).toBe(15);
  });
});
