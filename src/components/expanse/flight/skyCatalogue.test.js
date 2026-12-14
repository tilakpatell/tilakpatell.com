import { describe, expect, it, vi } from 'vitest';
import { projectStars, starGrid } from './skyCatalogue';
import { starPlate } from './starPlate';

const side = starGrid('high');
const width = side + 2;
const read = (map, face, x, y) => {
  const offset = 4 * ((face * width + y) * width + x);
  return Array.from(map.slice(offset, offset + 4));
};
const middle = side / 2 + 1;

describe('the night sky of a landing', () => {
  it('uses distance from the observer and retains the brightest star in a beam', () => {
    const bright = [12,1,1, 3, 1,.8,.6];
    const faint = [12,1,1, 7, .7,.8,1];
    const eye = [2,1,1];
    const data = projectStars([...bright, ...faint], eye, side);
    const centre = read(data, 0, middle, middle);
    expect(centre[2]).toBeGreaterThan(127);
    expect(centre[3]).toBeGreaterThan(0);
    expect(read(projectStars([...faint, ...bright], eye, side), 0, middle, middle)).toEqual(centre);
    expect(read(projectStars(bright, [-100,1,1], side), 0, middle, middle)[3]).toBeLessThan(centre[3]);
    expect(read(projectStars(bright, [12,1,1], side), 0, middle, middle)[3]).toBe(0);
  });

  it('includes both sides of a face seam and orients the negative pole', () => {
    const data = projectStars([1,1,0, 2, .75,.9,1, 0,0,-1, 1, 1,.95,.9], [0,0,0], side);
    const x = read(data, 0, side + 1, middle);
    const y = read(data, 2, middle, side + 1);
    expect(x[3]).toBeGreaterThan(0);
    expect(x).toEqual(y);
    expect(read(data, 5, middle, middle)[3]).toBeGreaterThan(0);
    expect(read(data, 4, middle, middle)[3]).toBe(0);
  });

  it('starts once, fades in the plate and frees the texture on departure', () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() };
    const sky = starPlate({ core: [1,0,0], drift: [0,0,0] }, 'high', () => worker);
    expect(worker.postMessage).not.toHaveBeenCalled();
    sky.tick(); sky.tick();
    expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({ tier: 'high', eye: [0,0,0] });
    worker.onmessage({ data: new Uint8Array(width * width * 6 * 4) });
    const texture = sky.uniforms.asCatalogue.value;
    expect(texture.image.width).toBe(width);
    expect(texture.image.height).toBe(6 * width);
    expect(worker.terminate).toHaveBeenCalledOnce();
    const dispose = vi.spyOn(texture, 'dispose');
    sky.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(sky.uniforms.asCatalogue.value).toBeNull();
  });

  it('cancels a pending job and keeps the ordinary field if workers are unavailable', () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() };
    const site = { core: [1,0,0], drift: [0,0,0] };
    const cancelled = starPlate(site, 'high', () => worker);
    cancelled.tick();
    cancelled.dispose();
    expect(worker.terminate).toHaveBeenCalledOnce();
    const failed = starPlate(site, 'ultra', () => { throw Error('worker unavailable'); });
    failed.tick();
    expect(failed.uniforms.asCatalogueGain.value).toBe(0);
    failed.dispose();
  });
});
