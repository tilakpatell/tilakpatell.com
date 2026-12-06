import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULTS, nameOf, setNames, upper } from './names';

afterEach(() => setNames(null));

describe('the sealed names', () => {
  it('says the neutral defaults until the seal is opened', () => {
    expect(nameOf('king')).toBe(DEFAULTS.king);
    expect(nameOf('playlist')).toBe(DEFAULTS.playlist);
    expect(nameOf('nothing')).toBe('');
    expect(nameOf('nothing', 'else')).toBe('else');
  });

  it('says the opened names, and the defaults for any it lacks', () => {
    setNames({ king: 'King Testname', nick: 'Testname' });
    expect(nameOf('king')).toBe('King Testname');
    expect(upper('nick')).toBe('TESTNAME');
    expect(nameOf('birthday')).toBe(DEFAULTS.birthday);
  });

  it('drops what is not a name, and forgets the last set', () => {
    setNames({ king: 3, nick: '  ', playlist: ' Pat’s mix ' });
    expect(nameOf('king')).toBe(DEFAULTS.king);
    expect(nameOf('nick')).toBe(DEFAULTS.nick);
    expect(nameOf('playlist')).toBe('Pat’s mix');
    setNames(undefined);
    expect(nameOf('playlist')).toBe(DEFAULTS.playlist);
  });

  it('has a neutral default for every key the world reads', () => {
    for (const k of ['king', 'kingTe', 'nick', 'birthday', 'birthdayShort', 'playlist', 'playlistBy', 'speech', 'speechNote', 'house', 'houseTe', 'family']) expect(DEFAULTS[k]).toBeTruthy();
  });
});
