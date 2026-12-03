import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import OnlineTab from './OnlineTab';

// useOnline()'s, as much of it as the tab reads
const peer = (id, name, more = {}) => ({ id, name, kind: 'xwing', level: 3, kills: 0, where: '/universe', ally: 'none', blocked: false, loadout: {}, factions: null, ...more });
const online = (more = {}, room = {}) => ({
  on: true,
  name: 'Alpha',
  where: '/universe',
  pointers: true,
  remember: true,
  guestTab: false,
  unread: 0,
  x: [],
  party: { party: null, invites: [], follow: false },
  client: null,
  suggest: () => 'Alpha',
  room: { status: 'online', self: { level: 5 }, peers: [], away: [], ...room },
  ...more,
});
const tab = (props) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <OnlineTab onLeave={() => {}} {...props} />
    </MemoryRouter>,
  );

describe('the flight menu’s Online tab', () => {
  it('says so on a page with no multiplayer', () => {
    expect(tab({ online: null })).toContain('Multiplayer isn’t on this page.');
  });

  it('is the way in while you’re offline: your callsign, one button, and what it gets you', () => {
    const html = tab({ online: online({ on: false }) });
    expect(html).toContain('Fly with whoever else is here');
    expect(html).toMatch(/<input[^>]*value="Alpha"/);
    expect(html).toMatch(/<button type="submit"[^>]*>Go online<\/button>/);
    expect(html).toContain('Once you’re online');
    expect(html).toContain('never see your IP address');
    expect(html).not.toContain('Go offline');
  });

  it('speaks of walking on the ground', () => {
    const html = tab({ online: online({ on: false }), afoot: true });
    expect(html).toContain('Walk with whoever else is here');
    expect(html).toContain('down here with you');
  });

  it('counts the pilots online, you too, and those where you are, never the blocked', () => {
    const peers = [peer('a', 'Bravo'), peer('b', 'Cass', { where: '/projects' }), peer('c', 'Hidden', { blocked: true })];
    const html = tab({ online: online({}, { peers }), ship: 'xwing' });
    expect(html).toContain('<p class="fm-big">3</p>');
    expect(html).toContain('pilots online · 1 here with you');
    expect(tab({ online: online({}, { peers }), afoot: true })).toContain('1 down here with you');
  });

  it('lists who’s online in the corner card’s rows: where they are, the way there, allies', () => {
    const peers = [peer('a', 'Bravo'), peer('b', 'Cass', { where: '/projects', ally: 'ally' }), peer('c', 'Delta', { ally: 'got' })];
    const html = tab({ online: online({}, { peers, away: [{ id: 'y', name: 'Yankee', seen: Date.now() - 864e5 }] }), ship: 'xwing' });
    expect(html).toContain('Who’s online');
    for (const name of ['Bravo', 'Cass', 'Delta', 'Yankee']) expect(html).toContain(`<b>${name}</b>`);
    expect(html).toContain('aria-label="Fly to Bravo"'); // (flying where you fly, and you have a ship)
    expect(html).toContain('where Cass is'); // (elsewhere: Go)
    expect(html).toContain('aria-label="Allies"');
    expect(html).toContain('Accept');
    expect(html).toContain('last seen');
  });

  it('says when you’re the only one, and that a ship is wanted to fly with them', () => {
    const html = tab({ online: online() });
    expect(html).toContain('<p class="fm-big">1</p>');
    expect(html).toContain('pilot online: just you so far');
    expect(html).toContain('No one else is online right now.');
    expect(html).toContain('Pick a ship to fly with them');
    expect(tab({ online: online(), ship: 'falcon' })).not.toContain('Pick a ship');
    expect(tab({ online: online(), afoot: true })).not.toContain('Pick a ship');
  });

  it('has you, your party with its ways in, and this browser’s switches', () => {
    const party = { party: { id: 'p', members: [{ id: 'me', name: 'Alpha', leader: true, you: true, present: true }, { id: 'a', name: 'Bravo', present: true }] }, invites: [{ from: 'z', name: 'Zed' }], follow: false };
    const html = tab({ online: online({ party, unread: 2, x: [{ view: { chip: 'Hunt 2/5' } }] }, { peers: [peer('a', 'Bravo', { mate: true })] }) });
    expect(html).toContain('You’re <b>Alpha</b> · Lv 5');
    expect(html).toContain('Rename');
    expect(html).toContain('Your party · 2 of 2 online · Hunt 2/5');
    expect(html).toContain('1 invite, 2 unread');
    for (const way of ['Party', 'Play', 'Quick chat']) expect(html).toMatch(new RegExp(`<button[^>]*aria-haspopup="dialog"[^>]*>${way}</button>`));
    expect(html).toContain('asks you to their party');
    expect(html).toContain('in your party');
    expect(html).toContain('Live pointers on pages, yours and theirs');
    expect(html).toContain('Remember me on this browser');
    expect(html).toContain('Go offline');
  });

  it('says a guest tab is one, in place of the key’s switches', () => {
    const html = tab({ online: online({ guestTab: true }) });
    expect(html).toContain('this one flies as a guest');
    expect(html).not.toContain('Remember me on this browser');
  });

  it('says it’s still connecting, and offers another go when it couldn’t', () => {
    const waiting = tab({ online: online({}, { status: 'connecting' }) });
    expect(waiting).toContain('Connecting…');
    expect(waiting).toContain('Looking for other pilots…');
    expect(waiting).not.toContain('fm-big');
    const failed = tab({ online: online({}, { status: 'failed' }) });
    expect(failed).toContain('Couldn’t connect');
    expect(failed).toContain('Try again');
    expect(failed).toContain('Go offline');
  });
});
