import { describe, expect, it } from 'vitest';
import { createAllyAsks } from './allyAsks';
import { INVITE_MS } from './partyTimes';

describe('the alliances asked for and not yet answered', () => {
  const rig = () => {
    const clock = { t: 1000 };
    const peers = new Map();
    const said = [];
    const lapsed = [];
    const asks = createAllyAsks({ now: () => clock.t, peers, say: (id) => said.push(id), unanswered: (name) => lapsed.push(name) });
    const here = (id, name = 'Rick') => peers.set(id, { id, name, blocked: false, ally: 'none' });
    return { clock, peers, said, lapsed, asks, here };
  };

  it('keep an ask till it’s cleared, said again at each heartbeat to a pilot here, and not to one away or blocked', () => {
    const { peers, said, asks, here } = rig();
    asks.ask('B', 'Rick');
    asks.beat();
    expect(said).toEqual([]); // (no row for them: kept, not said)
    here('B');
    asks.beat();
    expect(said).toEqual(['B']);
    peers.get('B').blocked = true;
    asks.beat();
    expect(said).toEqual(['B']);
    asks.clear('B');
    peers.get('B').blocked = false;
    asks.beat();
    expect(said).toEqual(['B']);
    expect(asks.has('B')).toBe(false);
  });

  it('let an ask go once INVITE_MS is up: its row’s ‘sent’ undone, and said to have gone unanswered', () => {
    const { clock, peers, said, lapsed, asks, here } = rig();
    asks.ask('B', null);
    asks.ask('B', 'Rick'); // (the name, once known; the first ask's time stands)
    here('B');
    peers.get('B').ally = 'sent';
    clock.t += INVITE_MS;
    asks.beat();
    expect(said).toEqual(['B']);
    clock.t += 1;
    asks.beat();
    expect(lapsed).toEqual(['Rick']);
    expect(peers.get('B').ally).toBe('none');
    expect(asks.size()).toBe(0);
  });
});
