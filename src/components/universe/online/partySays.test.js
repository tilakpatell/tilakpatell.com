import { describe, expect, it } from 'vitest';
import { partySays } from './partySays';

const member = (name, more = {}) => ({ id: name, name, present: true, leader: false, you: false, ...more });

describe('the party in a line', () => {
  it('says there is none, with no link and with no party', () => {
    expect(partySays(null)).toEqual({ says: 'Not in a party', waits: '' });
    expect(partySays({ party: null, unread: 0, x: [] })).toEqual({ says: 'Not in a party', waits: '' });
    expect(partySays({ party: { party: null, invites: [] } }).says).toBe('Not in a party');
  });

  it('names whose it is and counts who of it is online', () => {
    const mine = { party: { members: [member('Alpha', { leader: true, you: true }), member('Bravo'), member('Cass', { present: false })] }, invites: [] };
    expect(partySays({ party: mine }).says).toBe('Your party · 2 of 3 online');
    const theirs = { party: { members: [member('Alpha', { you: true }), member('Bravo', { leader: true })] }, invites: [] };
    expect(partySays({ party: theirs }).says).toBe('Bravo’s party · 2 of 2 online');
    // (a roster heard before its leader is: nobody's name to give)
    expect(partySays({ party: { party: { members: [member('Alpha', { you: true })] }, invites: [] } }).says).toBe('Their’s party · 1 of 1 online');
  });

  it('adds what you’re playing: the first pack with a chip', () => {
    const party = { party: { members: [member('Alpha', { leader: true, you: true })] }, invites: [] };
    const x = [{ view: { chip: null } }, { view: { chip: 'Hunt 2/5' } }, { view: { chip: 'You’re it' } }];
    expect(partySays({ party, x }).says).toBe('Your party · 1 of 1 online · Hunt 2/5');
    expect(partySays({ party: null, x }).says).toBe('Not in a party · Hunt 2/5');
  });

  it('counts what waits: invites, then unread lines', () => {
    expect(partySays({ party: { party: null, invites: [{}] }, unread: 0 }).waits).toBe('1 invite');
    expect(partySays({ party: { party: null, invites: [{}, {}] }, unread: 3 }).waits).toBe('2 invites, 3 unread');
    expect(partySays({ party: { party: null, invites: [] }, unread: 1 }).waits).toBe('1 unread');
  });
});
