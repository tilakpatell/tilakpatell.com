import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { prepareFlightCabin } from './flightCabin';
import { cabinEnvironment } from './cabin';
import { createLiveProbe, sharpen } from './liveProbe';

const { freeGenerator } = vi.hoisted(() => ({ freeGenerator: vi.fn() }));
vi.mock('three', async (original) => ({
  ...await original(),
  PMREMGenerator: class { dispose = freeGenerator; },
}));
const { live } = vi.hoisted(() => ({ live: {} }));
vi.mock('./liveProbe', async (original) => ({
  createLiveProbe: vi.fn(() => live.probe),
  sharpen: vi.fn(),
  seatAniso: (await original()).seatAniso,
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

it('with a live probe, takes its first cube behind the blink and fits the cabin to it before the warm', async () => {
  const { built, opts } = request();
  built.eye = [0, 1.2, 0.3];
  built.liveIntensity = 0.8;
  const order = [];
  const cube = new Texture();
  live.probe = {
    box: vi.fn(() => order.push('box')),
    take: vi.fn(() => (order.push('take'), cube)),
    fit: vi.fn(() => order.push('fit')),
    dispose: vi.fn(),
  };
  opts.warm = vi.fn(async () => order.push('warm'));
  const outside = {};
  const seat = await prepareFlightCabin({ ...opts, options: { tier: 'high' }, live: { size: 128, aniso: 16, outside: () => outside } });
  expect(createLiveProbe).toHaveBeenCalledWith(expect.objectContaining({ size: 128 }));
  expect(sharpen).toHaveBeenCalledWith(built.inside, 16);
  expect(order).toEqual(['box', 'take', 'fit', 'warm']);
  expect(live.probe.take.mock.calls[0][0]).toBe(outside);
  // (the sky alone: the cabin's drawn into the cubes after, once its shaders are made)
  expect(live.probe.take.mock.calls[0][1]).not.toBe(seat.scene);
  expect(live.probe.take.mock.calls[0][1].children).toHaveLength(0);
  // (and no painted sphere made, to be replaced before it's seen)
  expect(cabinEnvironment).not.toHaveBeenCalled();
  expect(live.probe.take.mock.calls[0][2].toArray()).toEqual(built.eye);
  expect(seat.scene.environment).toBe(cube);
  expect(seat.scene.environmentIntensity).toBe(0.8);
  expect(seat.live).toBe(live.probe);
  // (the generator kept for the probe’s filtering till the seat’s left)
  expect(freeGenerator).not.toHaveBeenCalled();
  seat.dispose();
  expect(live.probe.dispose).toHaveBeenCalledTimes(1);
  expect(freeGenerator).toHaveBeenCalledTimes(1);
});

it('gives the cruiser’s cel paint no live probe', async () => {
  const { opts } = request();
  const seat = await prepareFlightCabin({ ...opts, kind: 'cruiser', live: { size: 128, aniso: 16, outside: () => ({}) } });
  expect(createLiveProbe).not.toHaveBeenCalled();
  expect(seat.live).toBeNull();
  expect(freeGenerator).toHaveBeenCalledTimes(1);
});

it('in the seat, a vehicle’s own world gives way to the live one, the vehicle still owning it', async () => {
  const environment = new Texture();
  const { built, opts } = request(environment);
  built.eye = [0, 1, 0];
  const own = new MeshStandardMaterial({ envMap: environment });
  const apart = new MeshStandardMaterial({ envMap: new Texture() });
  built.inside.add(new Mesh(new BufferGeometry(), own), new Mesh(new BufferGeometry(), apart));
  const freed = vi.spyOn(environment, 'dispose');
  const cube = new Texture();
  live.probe = { box: vi.fn(), take: vi.fn(() => cube), fit: vi.fn(), dispose: vi.fn() };
  const seat = await prepareFlightCabin({ ...opts, live: { size: 64, aniso: 8, outside: () => ({}) } });
  expect(seat.scene.environment).toBe(cube);
  expect(own.envMap).toBeNull();
  expect(apart.envMap).not.toBeNull();
  expect(cabinEnvironment).not.toHaveBeenCalled();
  seat.dispose();
  expect(built.dispose).toHaveBeenCalledTimes(1);
  expect(freed).not.toHaveBeenCalled();
});
