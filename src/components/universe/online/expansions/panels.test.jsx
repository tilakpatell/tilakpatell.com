// The Play tab and its packs' panels, drawn from views the rules really make
// (each pack's rules played at a table, ./fixtures/world.js), and pressed:
// what a button asks of its pack. A panel with a clock is drawn through its
// view part, given the time.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import PlayTab from './PlayTab';
import PlayCalls from './PlayCalls';
import { EXPANSIONS } from './registry';
import { createExpansionLink } from './link';
import { partyOf, seat, table } from './fixtures/world';
import * as huntRules from './hunt/rules';
import * as tagRules from './tag/rules';
import * as readyRules from './ready/rules';
import * as pingRules from './ping/rules';
import { HuntView } from './hunt/Panel';
import TagPanel from './tag/Panel';
import { ReadyView, Vote } from './ready/Panel';
import PingPanel from './ping/Panel';
import * as crewRules from './crew/rules';
import CrewPanel from './crew/Panel';

const html = (el) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>);
const words = (el) =>
  html(el)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const elements = (node, out = []) => {
  if (Array.isArray(node)) for (const n of node) elements(n, out);
  else if (node?.props) {
    out.push(node);
    elements(node.props.children, out);
  }
  return out;
};
const textOf = (node) => (Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'string' || typeof node === 'number' ? String(node) : node?.props ? textOf(node.props.children) : '');
const button = (tree, text) => elements(tree).find((el) => el.type === 'button' && textOf(el).trim() === text) ?? null;

const IDS = ['ann', 'bob', 'cat'];
const party = partyOf('ann', IDS);
const crew = (rules, opts = {}) => {
  const seats = IDS.map((id) => seat(rules, { id, where: '/contact', party, peers: IDS.filter((x) => x !== id).map((x) => ({ id: x, name: x.toUpperCase(), where: '/contact', mate: true, ally: false })), ...opts }));
  return { ann: seats[0], bob: seats[1], cat: seats[2], t: table(seats) };
};

describe('the Play tab', () => {
  // every pack idle, as a link with no one about has them
  const idle = () => createExpansionLink({ self: { id: 'me', name: 'Me', where: '/universe' }, peers: new Map(), list: EXPANSIONS }).snapshot();

  it('has a card for every expansion in the registry, in its order, each with its blurb', () => {
    const out = html(<PlayTab online={{ x: idle(), xAct: () => false }} />);
    expect([...out.matchAll(/data-pack="([a-z]+)"/g)].map((m) => m[1])).toEqual(EXPANSIONS.map((x) => x.id));
    for (const x of EXPANSIONS) {
      expect(out).toContain(`<h3 class="party-title">${x.name}</h3>`);
      expect(out).toContain(x.blurb);
    }
    expect(out).not.toContain('data-active');
    expect(out).not.toContain('play-now');
  });

  it('marks the card of one that’s on, with what it’s doing', () => {
    const x = idle().map((pack) => (pack.id === 'tag' ? { ...pack, view: { ...pack.view, active: true, chip: 'You’re it' } } : pack));
    const out = html(<PlayTab online={{ x, xAct: () => false }} />);
    expect(out).toMatch(/<li class="play-card" data-pack="tag" data-active="true">/);
    expect(out).toContain('<span class="play-now">You’re it</span>');
  });

  it('is only its opening line with no link', () => {
    expect(html(<PlayTab online={{ xAct: () => false }} />)).not.toContain('play-card');
  });
});

describe('the scavenger hunt’s panel', () => {
  it('says what’s needed, or offers the leader each size', () => {
    const { ann, bob } = crew(huntRules);
    expect(words(<HuntView view={bob.view()} now={0} />)).toBe('Only the leader starts one');
    const act = vi.fn();
    const tree = HuntView({ view: ann.view(), act, now: 0 });
    expect(elements(tree).filter((el) => el.type === 'button').map(textOf)).toEqual(['3 places', '5 places', '8 places']);
    button(tree, '5 places').props.onClick();
    expect(act).toHaveBeenCalledWith('start', 5);
  });

  it('counts down, then lists the places with Go, the scores and the leader’s Stop', () => {
    const { ann, bob, t } = crew(huntRules);
    ann.act('start', 3);
    t.deliver();
    expect(words(<HuntView view={bob.view()} now={bob.now} />)).toContain('Starts in 5');
    t.pass(huntRules.COUNTDOWN);
    const [first] = bob.view().hunt.places;
    bob.where = first.where;
    bob.event({ type: 'self' });
    const out = words(<HuntView view={bob.view()} now={bob.now} />);
    expect(out).toContain('The hunt is on 10:00 left');
    expect(out).toContain(`${first.name} Found`);
    expect(out).toContain('BOB you In front 1/3');
    expect(out).not.toContain('Stop the hunt');
    const act = vi.fn();
    const go = vi.fn();
    const mine = HuntView({ view: bob.view(), act, go, now: bob.now });
    elements(mine).filter((el) => el.type === 'button' && textOf(el) === 'Go')[0].props.onClick();
    expect(go).toHaveBeenCalledWith(bob.view().hunt.places[1].where);
    const led = HuntView({ view: ann.view(), act, go, now: ann.now });
    button(led, 'Stop the hunt').props.onClick();
    expect(act).toHaveBeenCalledWith('stop');
  });

  it('says how the last one came out', () => {
    const { ann, bob, t } = crew(huntRules);
    ann.act('start', 3);
    t.deliver();
    t.pass(huntRules.COUNTDOWN);
    for (const p of bob.view().hunt.places) {
      bob.where = p.where;
      bob.event({ type: 'self' });
      ann.peers.find((r) => r.id === 'bob').where = p.where;
      ann.event({ type: 'peer', id: 'bob' });
    }
    t.deliver();
    expect(words(<HuntView view={bob.view()} now={0} />)).toContain('You won the last hunt');
    expect(words(<HuntView view={ann.view()} now={0} />)).toContain('BOB won the last hunt');
    expect(words(<HuntView view={ann.view()} now={0} />)).toContain('3 places 5 places 8 places'); // (and the leader may start another)
  });
});

describe('tag’s panel', () => {
  const HERE = '/middle-earth/bree';
  const pair = (near) => {
    const peers = (id) => [{ id, name: id.toUpperCase(), where: HERE, mate: false, ally: false }];
    return [seat(tagRules, { id: 'ann', where: HERE, peers: peers('bob'), near }), seat(tagRules, { id: 'bob', where: HERE, peers: peers('ann'), near })];
  };

  it('says what’s needed where no world says who’s near', () => {
    expect(words(<TagPanel view={pair(null)[0].view()} />)).toBe('Only in a world you’re walking');
  });

  it('offers a game, says who’s it, and lets whoever is it end it', () => {
    const [ann, bob] = pair(() => 20);
    const act = vi.fn();
    button(TagPanel({ view: ann.view(), act }), 'Play tag').props.onClick();
    expect(act).toHaveBeenCalledWith('start');
    ann.act('start');
    table([ann, bob]).deliver();
    expect(words(<TagPanel view={ann.view()} />)).toContain('You’re it');
    expect(words(<TagPanel view={bob.view()} />)).toBe('ANN is it: keep away');
    button(TagPanel({ view: ann.view(), act }), 'End the game').props.onClick();
    expect(act).toHaveBeenLastCalledWith('stop');
    expect(button(TagPanel({ view: bob.view(), act }), 'End the game')).toBeNull();
  });
});

describe('the ready check’s panel', () => {
  it('says what’s needed, or offers the leader both asks', () => {
    const { ann, bob } = crew(readyRules);
    expect(words(<ReadyView view={bob.view()} now={0} />)).toBe('Only the leader asks');
    const act = vi.fn();
    const tree = ReadyView({ view: ann.view(), act, now: 0 });
    button(tree, 'Ask: ready?').props.onClick();
    expect(act).toHaveBeenCalledWith('ask', 'ready');
    expect(elements(tree).some((el) => el.type === Vote)).toBe(true);
  });

  it('lists the site’s places to vote on, by name', () => {
    const out = html(<Vote act={() => {}} />);
    expect(out).toContain('Put where to go next to a vote');
    expect(out).toContain('<span>Hogwarts</span>');
    expect(out).toContain('0/4 places');
    expect(out).toMatch(/aria-disabled="true"[^>]*>Start the vote/);
  });

  it('shows an ask with its answers to give, then what you said', () => {
    const { ann, bob, t } = crew(readyRules);
    ann.act('ask', 'ready');
    t.deliver();
    expect(words(<ReadyView view={bob.view()} now={bob.now} />)).toBe('ANN asks: ready? 1 of 3 answered · 30 s Ready Not yet');
    const act = vi.fn();
    button(ReadyView({ view: bob.view(), act, now: bob.now }), 'Not yet').props.onClick();
    expect(act).toHaveBeenCalledWith('answer', 0);
    bob.act('answer', 1);
    expect(words(<ReadyView view={bob.view()} now={bob.now} />)).toContain('You said you’re ready');
    expect(words(<ReadyView view={ann.view()} now={ann.now} />)).toContain('You asked: ready?');
  });

  it('shows a vote’s places, and the place it chose with Go', () => {
    const { ann, bob, cat, t } = crew(readyRules);
    ann.act('ask', 'vote', ['/hogwarts', '/earth']);
    t.deliver();
    const act = vi.fn();
    button(ReadyView({ view: bob.view(), act, now: bob.now }), 'Earth').props.onClick();
    expect(act).toHaveBeenCalledWith('answer', 1);
    for (const s of [ann, bob, cat]) s.act('answer', 1);
    t.deliver();
    t.pass(1000);
    const go = vi.fn();
    const tree = ReadyView({ view: cat.view(), act, go, now: cat.now });
    expect(textOf(tree)).toContain('The party chose Earth');
    button(tree, 'Go').props.onClick();
    expect(go).toHaveBeenCalledWith('/earth');
  });
});

describe('the pings’ panel', () => {
  it('says what’s needed with no one to hear, and offers each call otherwise', () => {
    const alone = seat(pingRules, { id: 'ann', peers: [] });
    expect(words(<PingPanel view={alone.view()} />)).toBe('No ally or party mate of yours is online');
    const ann = seat(pingRules, { id: 'ann', peers: ['bob'] });
    const out = html(<PingPanel view={ann.view()} act={() => true} />);
    for (const p of pingRules.PINGS) expect(out).toContain(`>${p}</button>`);
  });
});

describe('the crew’s panel', () => {
  const flyer = (id, peers) => {
    const s = seat(crewRules, { id, where: '/universe', peers: peers.map((p) => ({ id: p, name: p.toUpperCase(), where: '/universe', mate: true, ally: false })) });
    return s;
  };
  it('says what’s needed until you fly, then offers each mate flying both ways', () => {
    const ann = flyer('ann', ['bob']);
    expect(words(<CrewPanel view={ann.view()} act={() => true} />)).toBe('Only while you fly a ship on the universe map');
    ann.act('kit', { flying: true, kind: 'falcon' });
    const act = vi.fn();
    const tree = CrewPanel({ view: ann.view(), act });
    expect(textOf(tree)).toContain('BOB');
    button(tree, 'Offer my guns').props.onClick();
    button(tree, 'Ride with them').props.onClick();
    expect(act.mock.calls).toEqual([
      ['offer', 'bob'],
      ['ask', 'bob'],
    ]);
  });
  it('seated, says who is where, as the crew’s pair, and lets you off', () => {
    const ann = flyer('ann', ['bob']);
    const bob = flyer('bob', ['ann']);
    ann.act('kit', { flying: true, kind: 'falcon' });
    bob.act('kit', { flying: true, kind: 'rv' });
    const t = table([ann, bob]);
    ann.act('offer', 'bob');
    t.deliver();
    bob.act('answer', true);
    t.deliver();
    expect(words(<CrewPanel view={ann.view()} act={() => true} />)).toContain('You fly the Millennium Falcon as Han; BOB is on the guns as Chewie.');
    const act = vi.fn();
    const tree = CrewPanel({ view: bob.view(), act });
    expect(textOf(tree)).toContain('You’re Chewie in the quad-laser well; ANN flies as Han.');
    button(tree, 'Leave the guns').props.onClick();
    expect(act).toHaveBeenCalledWith('leave');
    button(tree, 'Ask for the controls').props.onClick();
    expect(act).toHaveBeenCalledWith('swap');
    expect(textOf(CrewPanel({ view: ann.view(), act }))).toContain('Hand over the controls');
    bob.act('swap');
    expect(textOf(CrewPanel({ view: bob.view(), act }))).toContain('Asked');
  });
});

describe('a pack’s notice', () => {
  it('is its words and a button an act, the main one marked', () => {
    const { ann, bob, t } = crew(readyRules);
    ann.act('ask', 'ready');
    t.deliver();
    const { call } = bob.view();
    const out = html(<PlayCalls calls={[{ id: 'ready', call }]} />);
    expect(out).toContain('<p>ANN asks: ready?</p>');
    expect(out).toMatch(/class="party-call notice" data-pack="ready"/);
    expect(out).toMatch(/class="btn btn-sm btn-primary"[^>]*>Ready</);
    expect(out).toMatch(/class="btn btn-sm btn-ghost"[^>]*>Not yet</);
  });

  it('hands a press to the host with whose it is', () => {
    const onAct = vi.fn();
    const call = { key: 'k', text: 'Alpha: meet here · Bree', acts: [{ label: 'Go', go: '/middle-earth/bree', goId: 'ann', name: 'dismiss', args: ['ann'], primary: true }, { label: 'Not now', name: 'dismiss', args: ['ann'] }] };
    button(PlayCalls({ calls: [{ id: 'ping', call }], onAct }), 'Go').props.onClick();
    expect(onAct).toHaveBeenCalledWith('ping', call.acts[0]);
  });

  it('is one for each pack with something to say, and nothing with none', () => {
    const say = (text) => ({ key: text, text, acts: [{ label: 'OK', name: 'dismiss' }] });
    const out = html(<PlayCalls calls={[{ id: 'hunt', call: say('The hunt was stopped') }, { id: 'ping', call: say('Alpha: meet here · Bree') }]} />);
    expect([...out.matchAll(/data-pack="([a-z]+)"/g)].map((m) => m[1])).toEqual(['hunt', 'ping']);
    expect(PlayCalls({ calls: [] })).toBeNull();
    expect(PlayCalls({})).toBeNull();
  });
});
