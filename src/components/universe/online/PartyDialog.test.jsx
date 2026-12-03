import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ChatTab, PartyCalls, PartySheet, PartyTab, QuickTab } from './PartyDialog';
import { QUIPS } from './quips';
import { CHAT_MAX, PARTY_MAX } from './partyWire';
import { SUMMON_GAP } from './partyLimits';
import { placeName } from './where';

// A part run by hand, as React would run it, for what a press does (there’s
// no DOM here): its hooks kept between runs, its effects run after each and
// again till its state settles, its timers on vitest’s clock; what it draws
// is read as elements, and a part inside it isn’t run. Only while `H.on`:
// the markup tests render through React’s own hooks.
const H = vi.hoisted(() => ({ on: false, hooks: [], at: 0, effects: [], dirty: false, navigate: () => {} }));
vi.mock('react', async (load) => {
  const React = await load();
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const slot = (make) => {
    const i = H.at++;
    H.hooks[i] ??= make(i);
    return H.hooks[i];
  };
  const own = {
    useState(init) {
      const s = slot(() => ({ v: typeof init === 'function' ? init() : init }));
      s.set ??= (next) => {
        const v = typeof next === 'function' ? next(s.v) : next;
        if (Object.is(v, s.v)) return;
        s.v = v;
        H.dirty = true;
      };
      return [s.v, s.set];
    },
    useRef: (current) => slot(() => ({ current })),
    useId: () => slot((i) => ({ id: `:h${i}:` })).id,
    useEffect(fn, deps) {
      const s = slot(() => ({}));
      if (same(s.deps, deps)) return;
      H.effects.push(() => {
        s.deps = deps;
        s.undo?.();
        const undo = fn();
        s.undo = typeof undo === 'function' ? undo : null;
      });
    },
  };
  const either = (name) => (...args) => (H.on ? own[name](...args) : React[name](...args));
  return { ...React, ...Object.fromEntries(Object.keys(own).map((name) => [name, either(name)])) };
});
vi.mock('react-router-dom', async (load) => {
  const Router = await load();
  const routed = Router.useNavigate; // (the router’s own, for the markup tests in a MemoryRouter)
  return { ...Router, useNavigate: () => (H.on ? H.navigate : routed()) };
});

// runs `Part` with `props` till it settles: → what it drew
function run(Part, props) {
  H.on = true;
  try {
    for (let n = 0; n < 20; n++) {
      H.at = 0;
      H.effects = [];
      H.dirty = false;
      const out = Part(props);
      if (H.dirty) continue; // (state set while drawing: drawn again before its effects, as React does)
      for (const fx of H.effects) fx();
      if (!H.dirty) return out;
    }
  } finally {
    H.on = false;
  }
  throw new Error('it never settles');
}
// every element drawn, depth first, and the words in one
const elements = (node, out = []) => {
  if (Array.isArray(node)) for (const n of node) elements(n, out);
  else if (node?.props) {
    out.push(node);
    elements(node.props.children, out);
  }
  return out;
};
const textOf = (node) => (Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' || typeof node === 'number' ? String(node) : node?.props ? textOf(node.props.children) : '');
const byLabel = (tree, label) => elements(tree).find((el) => el.props['aria-label'] === label) ?? null;
const byText = (tree, text) => elements(tree).find((el) => el.type === 'button' && textOf(el).trim() === text) ?? null;
const status = (tree) => elements(tree).find((el) => el.props.role === 'status') ?? null;
beforeEach(() => {
  H.hooks = [];
});
afterEach(() => {
  for (const s of H.hooks) s?.undo?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const ALPHA = 'a'.repeat(64);
const BRAVO = 'b'.repeat(64);
const CHARLIE = 'c'.repeat(64);
const DELTA = 'd'.repeat(64);
const ECHO = 'e'.repeat(64);
const PARTY = '0123456789abcdef';

const member = (id, name, rest = {}) => ({ id, name, since: 1, present: true, where: '/projects', leader: false, you: false, ...rest });
// your party as the link's snapshot has it: you (Alpha) lead, Bravo is in Bree, Charlie's offline
const led = { id: PARTY, leader: ALPHA, epoch: 3, members: [member(ALPHA, 'Alpha', { leader: true, you: true }), member(BRAVO, 'Bravo', { where: '/middle-earth/bree' }), member(CHARLIE, 'Charlie', { present: false, where: null })] };
// …and as a member of Bravo's
const theirs = { id: PARTY, leader: BRAVO, epoch: 4, members: [member(BRAVO, 'Bravo', { leader: true, where: '/middle-earth/bree' }), member(ALPHA, 'Alpha', { you: true })] };
const peers = [
  { id: BRAVO, name: 'Bravo', ally: 'none', blocked: false, where: '/middle-earth/bree' },
  { id: DELTA, name: 'Delta', ally: 'ally', blocked: false, where: '/projects' },
  { id: ECHO, name: '', ally: 'none', blocked: true, where: null },
];

// the online state as useOnline.js hands it over, online on /projects
const online = (over = {}) => ({
  on: true,
  name: 'Alpha',
  where: '/projects',
  room: { status: 'online', self: { name: 'Alpha' }, peers, away: [] },
  party: { party: null, invites: [], follow: false },
  chat: [],
  unread: 0,
  markRead() {},
  say: async () => true,
  quip() {},
  partyDo() {},
  followLeader: false,
  setFollowLeader() {},
  suggest: () => 'Alpha',
  goOnline() {},
  retry() {},
  follow() {},
  ...over,
});
const html = (el) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>);
const words = (el) =>
  html(el)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// a member's row, by their name
const row = (markup, name) => markup.split('<li').find((li) => li.includes(`<b>${name}</b>`)) ?? '';

describe('the party dialog', () => {
  it('is a modal dialog named by its title', () => {
    const out = html(<PartySheet online={online()} request={{ tab: null }} onClose={() => {}} />);
    expect(out).toMatch(/role="dialog"/);
    expect(out).toMatch(/aria-modal="true"/);
    const named = out.match(/aria-labelledby="([^"]+)"/)[1];
    expect(out).toMatch(new RegExp(`<h2 id="${named}" class="dialog-title"[^>]*>Party</h2>`));
    expect(out).toContain('aria-label="Close"'); // (not “Close the party”: that reads as ending it)
  });

  it('has four tabs in the house switch, the party’s first', () => {
    const out = html(<PartySheet online={online()} request={{ tab: null }} onClose={() => {}} />);
    expect(out).toMatch(/class="party-tabs switch" data-size="md" role="tablist"/);
    const tabs = [...out.matchAll(/role="tab"[^>]*aria-selected="(true|false)"[^>]*>([^<]+)/g)].map((m) => [m[2], m[1]]);
    expect(tabs).toEqual([
      ['Party', 'true'],
      ['Chat', 'false'],
      ['Quick chat', 'false'],
      ['Play', 'false'],
    ]);
    expect(out).toMatch(/role="tabpanel"/);
  });

  it('opens on the tab it was asked for, and on the party’s for one it doesn’t have', () => {
    const quick = html(<PartySheet online={online()} request={{ tab: 'quick' }} onClose={() => {}} />);
    expect(quick).toMatch(/aria-selected="true"[^>]*>Quick chat/);
    expect(quick).toContain('On my way');
    const odd = html(<PartySheet online={online()} request={{ tab: 'settings' }} onClose={() => {}} />);
    expect(odd).toMatch(/aria-selected="true"[^>]*>Party/);
  });

  it('opens on Play with a card for each expansion, and offline with the way online instead', () => {
    const x = [{ id: 'hunt', name: 'Scavenger hunt', blurb: 'A race round the site.', scope: 'party', view: { active: true, chip: 'Hunt 2/5', call: null } }];
    const play = html(<PartySheet online={online({ x })} request={{ tab: 'play' }} onClose={() => {}} />);
    expect(play).toMatch(/aria-selected="true"[^>]*>Play/);
    expect(play).toMatch(/<li class="play-card" data-pack="hunt" data-active="true">/);
    expect(play).toContain('Scavenger hunt');
    expect(play).toContain('Hunt 2/5');
    const off = html(<PartySheet online={online({ on: false, x: [], room: { status: 'off', peers: [] } })} request={{ tab: 'play' }} onClose={() => {}} />);
    expect(off).toContain('Go online');
    expect(off).not.toContain('play-card');
  });

  // the sheet run by hand, on a stand-in window and document: → what it drew, and the keys its effect listens for
  const sheetKeys = () => {
    const heard = {};
    vi.stubGlobal('window', { addEventListener: (type, fn) => (heard[type] = fn), removeEventListener() {} });
    vi.stubGlobal('document', { activeElement: null, documentElement: { style: {} }, querySelector: () => null });
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const tree = run(PartySheet, { online: online({ party: { party: led, invites: [], follow: false } }), request: { tab: 'chat' }, onClose() {} });
    return { tree, heard };
  };

  it('keeps Tab in the sheet, but lets the browser take its own step from a stop it made there', () => {
    const { tree, heard } = sheetKeys();
    const stop = (name) => ({ name, disabled: false, tabIndex: 0, getClientRects: () => [{}], focus: vi.fn() });
    const [tab, close, say, send] = ['tab', 'close', 'say', 'send'].map(stop);
    const list = { name: 'the chat’s list: a stop of the browser’s own once it scrolls' };
    const inside = [tab, close, list, say, send];
    elements(tree).find((el) => el.props.role === 'dialog').props.ref.current = { contains: (el) => inside.includes(el), querySelectorAll: () => [tab, close, say, send] };
    // → whether the sheet took the step itself
    const press = (at, shiftKey = false) => {
      document.activeElement = at;
      const e = { key: 'Tab', shiftKey, preventDefault: vi.fn(), stopPropagation: vi.fn() };
      heard.keydown(e);
      return e.preventDefault.mock.calls.length > 0;
    };
    // from the list on to the field, or back to Close: the browser’s own steps
    expect(press(list)).toBe(false);
    expect(press(list, true)).toBe(false);
    expect(tab.focus).not.toHaveBeenCalled();
    // round at an end, and back in from outside, as before
    expect(press(send)).toBe(true);
    expect(tab.focus).toHaveBeenCalledTimes(1);
    expect(press({ name: 'the page under it' })).toBe(true);
    expect(tab.focus).toHaveBeenCalledTimes(2);
  });

  it('takes Tab back from a control gone dead under focus, as Send is while a line goes', () => {
    const { tree, heard } = sheetKeys();
    const stop = (name, disabled = false) => ({ name, disabled, tabIndex: 0, getClientRects: () => [{}], focus: vi.fn() });
    const [tab, close, say] = ['tab', 'close', 'say'].map((n) => stop(n));
    const send = stop('send', true); // (pressed from the keyboard: focus still on it, in a browser that leaves it there)
    const inside = [tab, close, say, send];
    elements(tree).find((el) => el.props.role === 'dialog').props.ref.current = { contains: (el) => inside.includes(el), querySelectorAll: () => inside };
    document.activeElement = send;
    const e = { key: 'Tab', shiftKey: false, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    heard.keydown(e);
    // (the browser’s own step from it is out of the sheet, past its last stop)
    expect(e.preventDefault).toHaveBeenCalled();
    expect(tab.focus).toHaveBeenCalledTimes(1);
  });

  it('keeps a key pressed in it from the world under it, but lets ⌘K and the like through', () => {
    const scrim = elements(sheetKeys().tree).find((el) => el.props.className === 'party-scrim');
    const key = (k, mod = null) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...(mod && { [mod]: true }), stopPropagation: vi.fn() });
    for (const k of ['ArrowRight', ' ', 'Enter', 'w']) {
      const e = key(k);
      scrim.props.onKeyDown(e);
      expect(e.stopPropagation).toHaveBeenCalled();
    }
    for (const mod of ['metaKey', 'ctrlKey', 'altKey']) {
      const e = key('k', mod);
      scrim.props.onKeyDown(e);
      expect(e.stopPropagation).not.toHaveBeenCalled();
    }
  });

  it('marks the Chat tab while a line waits unread', () => {
    const party = { party: led, invites: [], follow: false };
    expect(html(<PartySheet online={online({ party, unread: 2 })} request={{ tab: 'party' }} onClose={() => {}} />)).toMatch(/>Chat<span class="party-dot"/);
    expect(html(<PartySheet online={online({ party, unread: 0 })} request={{ tab: 'party' }} onClose={() => {}} />)).not.toContain('party-dot');
  });
});

describe('the Party tab', () => {
  it('offline, is the corner’s way online', () => {
    const out = html(<PartyTab online={online({ on: false, party: null, room: { status: 'off', peers: [] } })} />);
    expect(out).toContain('Your callsign');
    expect(out).toContain('value="Alpha"');
    expect(out).toMatch(/<button type="submit" class="btn btn-primary btn-sm">Go online<\/button>/);
    expect(out).toContain('public Nostr relays');
  });

  it('says so while it looks for the others, and offers another go when it can’t', () => {
    expect(words(<PartyTab online={online({ party: null, room: { status: 'connecting', peers: [] } })} />)).toContain('Looking for other pilots…');
    expect(words(<PartyTab online={online({ party: null, room: { status: 'failed', peers: [] } })} />)).toContain('Couldn’t reach the other pilots. Try again');
  });

  it('out of a party, offers to start one, and shows the invites waiting', () => {
    const invite = { from: BRAVO, name: 'Bravo', party: 'fedcba9876543210', leader: BRAVO, at: 1 };
    const out = html(<PartyTab online={online({ party: { party: null, invites: [invite], follow: false } })} />);
    expect(out).toMatch(/<button type="button" class="btn btn-primary btn-sm">Start a party<\/button>/);
    expect(words(<PartyTab online={online({ party: { party: null, invites: [invite], follow: false } })} />)).toContain('Bravo asks you to their party');
    expect(out).toContain('aria-label="Join Bravo’s party"');
    expect(out).toContain('aria-label="Turn down Bravo’s invite"');
  });

  it('lists the members: the leader, you, and where each is or that they’re offline', () => {
    const out = html(<PartyTab online={online({ party: { party: led, invites: [], follow: false } })} />);
    expect(row(out, 'Alpha')).toMatch(/leader/);
    expect(row(out, 'Alpha')).toMatch(/you/);
    expect(row(out, 'Bravo')).toContain('Bree');
    expect(row(out, 'Charlie')).toContain('not online');
    expect(row(out, 'Charlie')).toContain('data-away');
    expect(words(<PartyTab online={online({ party: { party: led, invites: [], follow: false } })} />)).toContain(`3 of ${PARTY_MAX}`);
  });

  it('gives the leader Remove, Make leader and Summon', () => {
    const out = html(<PartyTab online={online({ party: { party: led, invites: [], follow: false } })} />);
    expect(out).toContain('aria-label="Make Bravo leader"');
    expect(out).toContain('aria-label="Remove Bravo from the party"');
    expect(out).toContain('aria-label="Remove Charlie from the party"');
    expect(out).not.toContain('aria-label="Make Charlie leader"'); // (offline: they'd hold the party up)
    expect(out).not.toContain('aria-label="Remove Alpha');
    expect(out).toMatch(/>Summon</);
    expect(out).not.toContain('Follow the leader');
  });

  it('invites only those online, not in it already and not blocked, your allies first', () => {
    const foxtrot = { id: 'f'.repeat(64), name: 'Foxtrot', ally: 'none', blocked: false, where: '/universe' };
    const out = html(<PartyTab online={online({ party: { party: led, invites: [], follow: false }, room: { status: 'online', peers: [foxtrot, ...peers] } })} />);
    expect(out.indexOf('Invite Delta')).toBeLessThan(out.indexOf('Invite Foxtrot'));
    expect(out).toContain('aria-label="Invite Delta to your party"');
    expect(out).not.toContain('aria-label="Invite Bravo');
    expect(out).not.toContain('Blocked');
    expect(out).toMatch(/>Leave the party</);
  });

  it('gives a member Leave and Follow the leader, and none of the leader’s', () => {
    const out = html(<PartyTab online={online({ party: { party: theirs, invites: [], follow: true }, followLeader: true })} />);
    expect(out).not.toContain('Make Bravo leader');
    expect(out).not.toContain('Remove Bravo');
    expect(out).not.toMatch(/>Summon</);
    expect(out).toContain('Follow the leader');
    expect(out).toMatch(/<button type="button" aria-pressed="true"[^>]*>On<\/button>/);
    expect(out).toMatch(/>Leave the party</);
    // (Bravo, elsewhere and online: a way to go to them)
    expect(out).toContain('aria-label="Go to Bree, where Bravo is"');
  });

  it('keeps an Invite pressed in the Tab order: “Asked”, and nothing more', () => {
    const partyDo = vi.fn();
    const props = { online: online({ party: { party: led, invites: [], follow: false }, partyDo }) };
    byLabel(run(PartyTab, props), 'Invite Delta to your party').props.onClick();
    expect(partyDo).toHaveBeenCalledWith('invite', DELTA);
    const asked = byLabel(run(PartyTab, props), 'Asked Delta to your party');
    expect(textOf(asked)).toBe('Asked');
    expect(asked.props.disabled).toBeFalsy(); // (a disabled button drops the keyboard’s place)
    expect(asked.props['aria-disabled']).toBe(true);
    asked.props.onClick();
    expect(partyDo).toHaveBeenCalledTimes(1);
  });

  it('tells the leader the summons went, and holds Summon for the gap the link keeps', () => {
    vi.useFakeTimers();
    const partyDo = vi.fn(() => true);
    const props = { online: online({ party: { party: led, invites: [], follow: false }, partyDo }) };
    let tree = run(PartyTab, props);
    expect(textOf(status(tree))).toBe(''); // (up already, so what comes into it is read out)
    byText(tree, 'Summon').props.onClick();
    expect(partyDo).toHaveBeenCalledWith('summon');
    tree = run(PartyTab, props);
    expect(textOf(status(tree))).toBe(`Summoned Bravo to ${placeName('/projects')}`);
    expect(byText(tree, 'Summon').props['aria-disabled']).toBe(true);
    byText(tree, 'Summon').props.onClick();
    expect(partyDo).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SUMMON_GAP);
    tree = run(PartyTab, props);
    expect(byText(tree, 'Summon').props['aria-disabled']).toBeFalsy();
    expect(textOf(status(tree))).toBe('');
  });

  it('tells the leader when a summons didn’t go', () => {
    const props = { online: online({ party: { party: led, invites: [], follow: false }, partyDo: () => false }) };
    byText(run(PartyTab, props), 'Summon').props.onClick();
    const tree = run(PartyTab, props);
    expect(textOf(status(tree))).toMatch(/didn’t go/);
    expect(byText(tree, 'Summon').props['aria-disabled']).toBeFalsy();
  });

  it('says when the party’s full, and offers no invites', () => {
    const many = { ...led, members: [...led.members, ...'45678'.split('').map((d) => member(d.repeat(64), `Pilot ${d}`))] };
    expect(many.members).toHaveLength(PARTY_MAX);
    const out = html(<PartyTab online={online({ party: { party: many, invites: [], follow: false } })} />);
    expect(out).toContain('Your party is full');
    expect(out).not.toContain('aria-label="Invite');
  });
});

describe('the Chat tab', () => {
  it('outside a party, says how to get one', () => {
    expect(words(<ChatTab online={online()} />)).toContain('Start or join a party to chat');
  });

  it('shows each line with who said it and when', () => {
    const chat = [
      { key: 1, from: BRAVO, name: 'Bravo', text: 'Meet at the Prancing Pony', seen: Date.UTC(2026, 9, 19, 18, 5), mine: false, party: PARTY },
      { key: 2, from: ALPHA, name: 'Alpha', text: 'On my way', seen: Date.UTC(2026, 9, 19, 18, 6), mine: true, party: PARTY },
    ];
    const out = html(<ChatTab online={online({ party: { party: led, invites: [], follow: false }, chat })} />);
    expect(row(out, 'Bravo')).toContain('Meet at the Prancing Pony');
    expect(row(out, 'Bravo')).toContain('<time dateTime="2026-10-19T18:05:00.000Z"');
    expect(row(out, 'Alpha')).toContain('data-mine');
    expect(out).toMatch(/aria-live="polite"/);
  });

  it('has its live list up while nothing’s been said, so the first line is heard', () => {
    const el = <ChatTab online={online({ party: { party: led, invites: [], follow: false } })} />;
    const out = html(el);
    expect(out).toMatch(/<ol[^>]*class="party-lines"[^>]*aria-live="polite"/);
    expect(out.match(/aria-live=/g)).toHaveLength(1);
    expect(words(el)).toContain('Nothing said yet this visit.');
  });

  it('shows only this party’s lines, not those of one you were in before', () => {
    const chat = [
      { key: 1, from: CHARLIE, name: 'Charlie', text: 'Only for the old lot', seen: 1, mine: false, party: 'fedcba9876543210' },
      { key: 2, from: BRAVO, name: 'Bravo', text: 'Welcome aboard', seen: 2, mine: false, party: PARTY },
    ];
    const both = words(<ChatTab online={online({ party: { party: led, invites: [], follow: false }, chat })} />);
    expect(both).toContain('Welcome aboard');
    expect(both).not.toContain('Only for the old lot');
    const old = words(<ChatTab online={online({ party: { party: led, invites: [], follow: false }, chat: chat.slice(0, 1) })} />);
    expect(old).not.toContain('Only for the old lot');
    expect(old).toContain('Nothing said yet this visit.');
  });

  it('has a field held to CHAT_MAX with its count, Send, and says the lines are sealed', () => {
    const out = html(<ChatTab online={online({ party: { party: led, invites: [], follow: false } })} />);
    expect(out).toMatch(/<input[^>]*class="party-input"/);
    expect(words(<ChatTab online={online({ party: { party: led, invites: [], follow: false } })} />)).toContain(`0/${CHAT_MAX}`);
    expect(out).toMatch(/<button type="submit"[^>]*>Send<\/button>/);
    expect(out).toMatch(/only your party/i);
    expect(out).toMatch(/sealed/);
  });

  it('can’t send while no one else in the party is online', () => {
    const alone = { ...led, members: [led.members[0], led.members[2]] };
    const out = html(<ChatTab online={online({ party: { party: alone, invites: [], follow: false } })} />);
    expect(out).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Send/);
    expect(out).toContain('No one else in your party is online');
  });
});

describe('the Quick chat tab', () => {
  it('is every quip as a button, and says who sees them', () => {
    const out = html(<QuickTab online={online()} />);
    for (const q of QUIPS) expect(out).toContain(`>${q}</button>`);
    expect(out.match(/<button/g)).toHaveLength(QUIPS.length);
    expect(out).toMatch(/everyone near/i);
  });

  it('offline, is the way online', () => {
    expect(html(<QuickTab online={online({ on: false, party: null, room: { status: 'off', peers: [] } })} />)).toContain('Go online');
  });

  it('says a line was said only when it went', () => {
    let goes = true;
    const props = { online: online({ quip: vi.fn(() => goes) }) };
    let tree = run(QuickTab, props);
    expect(textOf(status(tree))).toBe(''); // (up already, so what comes into it is read out)
    byText(tree, 'Thanks').props.onClick();
    tree = run(QuickTab, props);
    expect(textOf(status(tree))).toBe('You said “Thanks”');
    goes = false; // (too soon after the last: the link holds it)
    byText(tree, 'Follow me').props.onClick();
    tree = run(QuickTab, props);
    expect(textOf(status(tree))).not.toMatch(/You said/);
    expect(textOf(status(tree))).toMatch(/Wait a moment/);
  });

  it('says the same line afresh each time, so it’s heard again', () => {
    const props = { online: online({ quip: () => true }) };
    let tree = run(QuickTab, props);
    byText(tree, 'Thanks').props.onClick();
    tree = run(QuickTab, props);
    const first = status(tree).props.children;
    byText(tree, 'Thanks').props.onClick();
    tree = run(QuickTab, props);
    expect(textOf(status(tree))).toBe('You said “Thanks”');
    expect(status(tree).props.children?.key).not.toBe(first?.key);
  });
});

describe('the party’s calls', () => {
  it('asks a summoned member to Go or not', () => {
    const out = html(<PartyCalls summon={{ from: BRAVO, name: 'Bravo', where: '/middle-earth/bree' }} onSummon={() => {}} />);
    expect(out.replace(/<[^>]+>/g, '')).toContain('Bravo summons the party to Bree');
    expect(out).toMatch(/>Go<\/button>/);
    expect(out).toMatch(/>Not now<\/button>/);
  });

  it('says it’s following the leader, with Stay', () => {
    const out = html(<PartyCalls moving={{ id: BRAVO, name: 'Bravo', where: '/middle-earth/bree' }} onStay={() => {}} />);
    expect(out.replace(/<[^>]+>/g, '')).toContain('Following Bravo to Bree');
    expect(out).toMatch(/>Stay<\/button>/);
  });

  it('is nothing with nothing to say', () => {
    expect(html(<PartyCalls />)).toBe('');
  });

  it('is the notices alone, for PartyHost’s live region, which is up before them', () => {
    const out = html(<PartyCalls summon={{ from: BRAVO, name: 'Bravo', where: '/middle-earth/bree' }} moving={{ id: BRAVO, name: 'Bravo', where: '/travel' }} />);
    expect(out).not.toMatch(/aria-live|role="status"/); // (a region of their own inside it would be read twice, or not at all)
    expect(out.match(/<div class="party-call notice"/g)).toHaveLength(2);
  });
});

describe('party.css', () => {
  it('never hides a live region while it’s empty: it has to be there before its words', () => {
    const css = readFileSync(new URL('./party.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => [sel.trim(), body.trim()]).filter(([sel]) => /party-fine|party-lines|party-calls/.test(sel));
    expect(rules.length).toBeGreaterThan(0);
    for (const [sel, body] of rules) expect(`${sel} { ${body} }`).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });
});
