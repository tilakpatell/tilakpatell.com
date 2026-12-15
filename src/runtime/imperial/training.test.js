import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { radiance, training } from './training';
import { TRAINING } from './rules';

describe('the training room', () => {
  it('bakes its slots, its well and the ring into the radiance', () => {
    const env = radiance(64, 32);
    const at = (x, y) => T.DataUtils.fromHalfFloat(env.image.data[(y * 64 + x) * 4 + 1]);
    expect(at(4, 12)).toBeGreaterThan(3); // a light slot
    expect(at(0, 12)).toBeLessThan(0.1); // the plate between
    expect(at(10, 0)).toBeGreaterThan(2); // the ceiling well
    env.dispose();
  });
  it('builds a walkable room round the emitter, with its door to the corridor', () => {
    const wear = new T.DataTexture(new Uint8Array(4), 1, 1);
    const room = training(() => wear);
    expect(room.spots.map((s) => s.name)).toContain('Emitter ring');
    expect(room.walkable(0, 0)).toBe(true);
    expect(room.walkable(TRAINING.radius, 0)).toBe(false);
    expect(room.walkable(0, TRAINING.door.z - 0.3)).toBe(true);
    expect(room.emitter.radius).toBe(TRAINING.ring);
    for (const s of room.spots) expect(room.walkable(s.position[0], s.position[2])).toBe(true);
    // the console's choice: the form of the day at Knight, then what is picked
    expect(room.spar()).toMatchObject({ level: 1, holo: null });
    room.choose('level', 2);
    room.choose('form', 1);
    expect(room.spar().level).toBe(2);
    room.dispose();
  });
});

describe('the training room’s look', () => {
  it('paints a tiling panel: seams low, the field inset, the ribs and rivets raised', async () => {
    const { panelHeight, panelMaps, POST } = await import('./trainingLook');
    expect(panelHeight(0, 0.5)).toBeLessThan(0.05);
    expect(panelHeight(0.5, 0.3125)).toBeGreaterThan(panelHeight(0.5, 0.25)); // a rib over the field
    expect(panelHeight(0.05, 0.05)).toBeGreaterThan(0.6);
    const maps = panelMaps(32);
    const arm = maps.arm.image.data;
    expect(arm[2]).toBeGreaterThan(150); // metal
    expect(maps.normal.image.data.length).toBe(32 * 32 * 4);
    maps.dispose();
    for (const level of ['low', 'mid', 'high', 'ultra']) expect(POST[level].bloom).toBeGreaterThan(0);
    expect(POST.low.ao).toBe(false);
    const { BLOOM_LOOK } = await import('./trainingLook');
    // only light brighter than lit paint blooms, in a tight halo
    expect(BLOOM_LOOK.threshold).toBeGreaterThan(2);
    expect(BLOOM_LOOK.radius).toBeLessThan(0.3);
  });
  it('keeps every level’s light in the air and moves it', () => {
    const wear = new T.DataTexture(new Uint8Array(4), 1, 1);
    for (const level of ['low', 'ultra']) {
      const room = training(() => wear, { level });
      const kinds = [];
      room.scene.traverse((o) => { if (o.material?.defines) kinds.push(...Object.keys(o.material.defines)); });
      expect(kinds).toEqual(expect.arrayContaining(['RING', 'SHAFT', 'DUST']));
      room.update(0.5);
      room.scene.traverse((o) => { if (o.material?.uniforms?.time) expect(o.material.uniforms.time.value).toBe(0.5); });
      room.dispose();
    }
  });
});
