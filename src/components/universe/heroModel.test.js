import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AGAIN, heroFile, loadHeroModel } from './heroModel';
import { shipAhead, takeShip } from './shipLoad';
import { FAR_FALCON as far, FLEET_FALCON as fleet, FULL as full, SMALL as small } from '../../lib/heroFile';
import { lighterUrl } from '../../lib/three/lighter';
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

  it('uses the textured Destroyer for the player at every level, including the map’s spare', async () => {
    const master = imperialHull('destroyer', 'near', 'high').url;
    expect(master).toBe('/models/imperial/star-destroyer.glb');
    for (const level of ['low', 'mid', 'high', 'ultra']) expect(heroFile('destroyer', master, level), level).toBe(master);
    expect(lighterUrl(master, 1024)).toBe('/models/imperial/star-destroyer.lo.glb');
    expect(lighterUrl(master, 8192)).toBe(master);
    loadGLTF.mockResolvedValueOnce('ship');
    shipAhead('destroyer');
    expect(await takeShip('destroyer', 'low')).toEqual({ copy: 'ship' });
    expect(loadGLTF).toHaveBeenCalledExactlyOnceWith(master);
  });

  it('retries the Destroyer without substituting an untextured fleet mesh', async () => {
    const master = heroFile('destroyer');
    loadGLTF.mockResolvedValueOnce(null).mockResolvedValueOnce('painted');
    const wait = vi.fn(async () => {});
    expect(await loadHeroModel(master, { wait })).toEqual({ copy: 'painted' });
    expect(loadGLTF.mock.calls).toEqual([[master], [master]]);
    expect(wait).toHaveBeenCalledExactlyOnceWith(AGAIN[0]);
  });
});
