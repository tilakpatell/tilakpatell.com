import { Group, Texture } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { prepareFlightCabin } from './flightCabin';
import { cabinEnvironment } from './cabin';

const { freeGenerator } = vi.hoisted(() => ({ freeGenerator: vi.fn() }));
vi.mock('three', async (original) => ({
  ...await original(),
  PMREMGenerator: class { dispose = freeGenerator; },
}));
vi.mock('./cabin', () => ({
  cabinEnvironment: vi.fn(() => new Texture()),
  pilotProbeLook: vi.fn(() => ({})),
}));

beforeEach(() => vi.clearAllMocks());

function request(environment) {
  const built = { inside: new Group(), outside: new Group(), dispose: vi.fn(), envIntensity: 0.55, environment };
  const opts = { build: vi.fn(async () => built), kind: 'falcon', options: { tier: 'low' }, current: () => true, warm: vi.fn() };
  return { built, opts };
}

it('warms the seat with its own probe and releases that probe on leaving', async () => {
  const { built, opts } = request();
  const seat = await prepareFlightCabin(opts);
  expect(opts.build).toHaveBeenCalledWith(expect.objectContaining({ level: { id: 'low' } }));
  expect(seat.scene.environmentIntensity).toBe(built.envIntensity);
  expect(seat.scene.children).toContain(built.inside);
  expect(opts.warm).toHaveBeenCalledWith(seat.scene, opts.camera, seat.scene);
  const freed = vi.spyOn(seat.scene.environment, 'dispose');
  seat.dispose();
  expect(freed).toHaveBeenCalledTimes(1);
  expect(freeGenerator).toHaveBeenCalledTimes(1);
});

it('leaves the authored environment with the vehicle that owns it', async () => {
  const environment = new Texture();
  const { built, opts } = request(environment);
  const freed = vi.spyOn(environment, 'dispose');
  const seat = await prepareFlightCabin(opts);
  expect(seat.scene.environment).toBe(environment);
  expect(cabinEnvironment).not.toHaveBeenCalled();
  seat.dispose();
  expect(built.dispose).toHaveBeenCalledTimes(1);
  expect(freed).not.toHaveBeenCalled();
});

it('releases a superseded seat and probe when shader warming finishes', async () => {
  const { built, opts } = request();
  const freed = vi.fn();
  opts.warm = async (scene) => {
    scene.environment.addEventListener('dispose', freed);
    opts.current = () => false;
  };
  const seat = await prepareFlightCabin({ ...opts, current: () => opts.current() });
  expect(seat).toBeNull();
  expect(freed).toHaveBeenCalledTimes(1);
  expect(built.dispose).toHaveBeenCalledTimes(1);
});
