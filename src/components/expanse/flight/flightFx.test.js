import { expect, it } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
import { createFlightFx } from './flightFx';
import { SHIP } from './flightRules';

it.each([false, true])('only shows streaks at speed with motion enabled (reduced %s)', (reduced) => {
  const scene = new Scene();
  const fx = createFlightFx(scene, { reduced });
  const lines = scene.getObjectByProperty('isLineSegments', true);
  const frame = { camera: new PerspectiveCamera(), phase: 'fly', at: [0, 0, 0] };
  fx.update(1 / 60, { ...frame, ship: { speed: SHIP.burn } });
  expect(lines.visible).toBe(!reduced);
  fx.update(1 / 60, { ...frame, ship: { speed: 0 } });
  expect(lines.visible).toBe(false);
  fx.dispose();
});

it('shows no streaks at any speed when told to have none', () => {
  const scene = new Scene();
  const fx = createFlightFx(scene, { rush: false });
  const lines = scene.getObjectByProperty('isLineSegments', true);
  fx.update(1 / 60, { camera: new PerspectiveCamera(), phase: 'fly', at: [0, 0, 0], ship: { speed: SHIP.burn } });
  expect(lines.visible).toBe(false);
  fx.dispose();
});
