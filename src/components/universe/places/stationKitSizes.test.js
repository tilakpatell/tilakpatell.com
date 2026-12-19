import { describe, expect, it } from 'vitest';
import { HANGAR, MOUTH, PARTS } from '../../../data/stationSizes';
import { PART, metre } from './stationKitSizes';

describe('a station’s true parts, each a named box in metres', () => {
  it('states a box in metres for every part, and its source', () => {
    for (const [name, p] of Object.entries(PART)) {
      expect(p.box, name).toHaveLength(3);
      for (const v of p.box) expect(v, name).toBeGreaterThan(0);
      expect(typeof p.source, name).toBe('string');
    }
  });

  it('takes from the stations’ table whatever the table states: mouths, the freighter’s hangar, a storey, a plate', () => {
    expect(PART.mouthFreighter.mouth).toEqual([MOUTH.freighter.width, MOUTH.freighter.height]);
    expect(PART.mouthFighter.mouth).toEqual([MOUTH.fighter.width, MOUTH.fighter.height]);
    expect(PART.mouthFreighter.hangar).toEqual([HANGAR.freighter.width, HANGAR.freighter.height, HANGAR.freighter.depth]);
    expect(PART.windowBand.box[1]).toBe(PARTS.storey.metres);
    expect(PART.plate.box[0]).toBeGreaterThanOrEqual(PARTS.plate.range[0]);
    expect(PART.plate.box[0]).toBeLessThanOrEqual(PARTS.plate.range[1]);
    expect(PART.hatch.box[1]).toBe(PARTS.door.metres);
  });

  it('names the parts as the kit’s list does, at its sizes (7799442933, section B)', () => {
    expect(PART.mouthFreighter.frame).toBe(6);
    expect(PART.windowBand.box).toEqual([14, 3.5, 0.6]);
    expect(PART.mouthFreighter.box).toEqual([62, 26, 6]);
    expect(PART.mouthFighter.box).toEqual([32, 14, 6]);
    expect(PART.navLight.box[0]).toBe(0.4);
    expect(PART.flood.box[0]).toBe(0.8);
    expect(PART.approachBar.box[0]).toBe(5);
    expect(PART.truss.box).toEqual([16, 4, 4]);
    expect(PART.tankSphere.box[0]).toBe(12);
    expect([PART.tankCylinder.box[0], PART.tankCylinder.box[1]]).toEqual([8, 24]);
    expect(PART.mast.box[1]).toBe(12);
    expect(PART.container.box).toEqual([2.4, 2.6, 6.1]);
    expect(PART.rack.holds).toBe(12);
    expect([PART.small.box[0], PART.smallMid.box[0], PART.smallBig.box[0]]).toEqual([0.5, 2, 8]);
  });

  it('gives a frame’s units a metre, so a part never grows with the frame it is built in', () => {
    expect(metre({ scale: 18 })).toBeCloseTo(1 / 18, 12);
    expect(metre({ scale: 1 })).toBe(1);
  });
});
