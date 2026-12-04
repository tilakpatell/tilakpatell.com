import { describe, expect, it } from 'vitest';
import { VIEWS, viewAt } from './view';

describe('the view from a common room’s windows', () => {
  it('is from where the room is: the towers high over the ground, the lake south of them', () => {
    expect(VIEWS.ravenclaw.height).toBeGreaterThan(VIEWS.gryffindor.height);
    for (const v of Object.values(VIEWS)) {
      // (+z is the lake’s: due south lies inside its span)
      expect(v.lake[0]).toBeLessThan(0);
      expect(v.lake[1]).toBeGreaterThan(0);
    }
  });

  it('drops the horizon the higher you are, and lights the sky by the hour', () => {
    expect(viewAt('ravenclaw', 12).dip).toBeLessThan(viewAt('gryffindor', 12).dip);
    expect(viewAt('gryffindor', 23).sky.stars).toBeGreaterThan(0.5);
    expect(viewAt('gryffindor', 12).sky.stars).toBe(0);
  });
});
