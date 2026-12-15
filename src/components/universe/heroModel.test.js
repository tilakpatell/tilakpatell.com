import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AGAIN, heroFile, loadHeroModel } from './heroModel';
import { shipAhead, takeShip } from './shipLoad';
import { FAR_FALCON as far, FLEET_FALCON as fleet, FULL as full, SMALL as small } from '../../lib/heroFile';
import { imperialHull } from '../../lib/three/imperial';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';

vi.mock('../../lib/detail', async (actual) => ({ ...await actual(), detailLevel: () => 'high' }));
vi.mock('../../lib/three/gltfCache', () => ({ cloneScene: vi.fn((g) => ({ copy: g })), loadGLTF: vi.fn() }));

describe('the model of the ship you fly', () => {
  beforeEach(() => vi.resetAllMocks());

  it('uses the device’s detail without a level from the caller', async () => {
    const file = heroFile('falcon', fleet);
    const original = {};
    loadGLTF.mockResolvedValueOnce(original);
    expect(await loadHeroModel(file)).toEqual({ copy: original });
    expect(loadGLTF.mock.calls).toEqual([[full]]);
    expect(cloneScene).toHaveBeenCalledExactlyOnceWith(original);
  });

  it('keeps a ship made ahead for its own detail and honours the level handed to a worker', async () => {
    loadGLTF.mockResolvedValueOnce('large').mockResolvedValueOnce('small');
    shipAhead('falcon');
    expect(await takeShip('falcon', 'mid')).toEqual({ copy: 'small' });
    expect(await takeShip('falcon', 'ultra')).toEqual({ copy: 'large' });
    expect(loadGLTF.mock.calls).toEqual([[full], [small]]);
  });

  it.each([[full, small], [small, far]])('tries the next smaller size if %s is missing', async (file, fallback) => {
    const original = {};
    loadGLTF.mockResolvedValueOnce(null).mockResolvedValueOnce(original);
    expect(await loadHeroModel(file)).toEqual({ copy: original });
    expect(loadGLTF.mock.calls).toEqual([[file], [fallback]]);
  });

  it('can still mount the distant copy if both painted sizes fail', async () => {
    const original = {};
    loadGLTF.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(original);
    expect(await loadHeroModel(full)).toEqual({ copy: original });
    expect(loadGLTF.mock.calls).toEqual([[full], [small], [far]]);
  });

  it('asks again after each pause, and takes the stand-in’s place as soon as a file comes', async () => {
    const original = {};
    const wait = vi.fn(async () => {});
    loadGLTF.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(original);
    expect(await loadHeroModel(full, { wait })).toEqual({ copy: original });
    expect(wait.mock.calls).toEqual([[AGAIN[0]]]);
    expect(loadGLTF.mock.calls).toEqual([[full], [small], [far], [full]]);
  });

  it('leaves the stand-in up only once every try has come to nothing', async () => {
    const wait = vi.fn(async () => {});
    loadGLTF.mockResolvedValue(null);
    expect(await loadHeroModel(small, { wait })).toBeNull();
    expect(wait.mock.calls).toEqual(AGAIN.map((ms) => [ms]));
    expect(loadGLTF.mock.calls).toEqual([[small], [far], [small], [far], [small], [far]]);
    expect(cloneScene).not.toHaveBeenCalled();
  });

  it('does not change another ship or give it a Falcon in place of a missing model', async () => {
    const file = heroFile('rv', '/models/universe/rv-wings.glb', 'low');
    loadGLTF.mockResolvedValueOnce(null);
    expect(await loadHeroModel(file)).toBeNull();
    expect(loadGLTF.mock.calls).toEqual([['/models/universe/rv-wings.glb']]);
  });
  it('takes the Star Destroyer’s cut from the fleet’s own rule: its plain far mesh on Low, the master above', () => {
    const master = imperialHull('destroyer', 'near', 'high').url;
    for (const level of ['mid', 'high', 'ultra']) expect(heroFile('destroyer', master, level), level).toBe(master);
    const low = heroFile('destroyer', master, 'low');
    expect(low).toBe(imperialHull('destroyer', 'near', 'low').url);
    expect(low).not.toBe(master);
    expect(low).toMatch(/\.far\.glb$/);
  });
});
