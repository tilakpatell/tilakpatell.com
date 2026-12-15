import { describe, expect, it } from 'vitest';
import { assertArrival, assertPicture, capturePlan, encodeArgs, frameTime } from './descent-film.mjs';

describe('the descent film', () => {
  it('keeps the diagnostic run at its original size and pace', () => {
    expect(capturePlan([])).toMatchObject({ film: false, quality: 'mid', ship: 'falcon', capital: null, width: 1280, height: 800, span: 40000, kind: 'rock', speed: 5.5 });
  });

  it('uses Ultra by default for the 4K film and accepts High and either destroyer entry', () => {
    expect(capturePlan(['--4k'])).toMatchObject({ film: true, quality: 'ultra', width: 3840, height: 2160 });
    expect(capturePlan(['--4k', '--quality', 'high', '--ship', 'destroyer'])).toMatchObject({ quality: 'high', capital: 'hover' });
    expect(capturePlan(['--4k', '--ship', 'destroyer', '--capital', 'setdown', '--for', '25'])).toMatchObject({ capital: 'setdown', span: 25000 });
    expect(capturePlan(['--ship', 'xwing', '--kind', 'rogue'])).toMatchObject({ ship: 'xwing', kind: 'rogue', capital: null });
  });

  it.each([['--4k', '--quality', 'low'], ['--ship', 'typo'], ['--ship', 'destroyer', '--capital', 'land'], ['--ship', 'rv', '--capital', 'hover'], ['--for', '0']])('rejects an impossible request %j', (...args) => {
    expect(() => capturePlan(args)).toThrow();
  });

  it('keeps the 24 fps clock in step for whole minutes', () => {
    expect([0, 1, 2, 3, 24, 1440].map(frameTime)).toEqual([0, 42, 83, 125, 1000, 60000]);
  });

  it('refuses a smaller or softened world behind a full-sized screenshot', () => {
    const full = { width: 3840, height: 2160, ratio: 1 };
    expect(() => assertPicture(full)).not.toThrow();
    expect(() => assertPicture({ ...full, width: 3839 })).toThrow();
    expect(() => assertPicture({ ...full, height: 1080 })).toThrow();
    expect(() => assertPicture({ ...full, ratio: 0.7 })).toThrow();
    expect(() => assertPicture(null)).toThrow();
  });

  it('checks the three camera angles, first draw and actual landing before encoding', () => {
    const shots = new Set(['wide', 'cloud', 'site']);
    const plan = { capital: 'setdown', kind: 'rock', film: true };
    const landed = { arrival: { kind: 'setdown' }, drawn: true };
    expect(() => assertArrival(plan, shots, landed)).not.toThrow();
    expect(() => assertArrival(plan, shots, { ...landed, arrival: { kind: 'hover' } })).toThrow(/hover/);
    expect(() => assertArrival(plan, shots, { ...landed, drawn: false })).toThrow(/draw/);
    expect(() => assertArrival(plan, new Set(['site']), landed)).toThrow(/wide/);
    expect(() => assertArrival({ film: true, kind: 'rogue' }, shots, { drawn: null })).not.toThrow();
  });

  it('encodes the numbered frames at the same rate, in BT.709 for web playback', () => {
    const args = encodeArgs('take');
    expect(args[args.indexOf('-framerate') + 1]).toBe('24');
    expect(args).toContain('libx264');
    expect(args).toContain('yuv420p');
    expect(args).toContain('bt709');
    expect(args).toContain('+faststart');
    expect(args.at(-1)).toMatch(/descent\.mp4$/);
  });
});
