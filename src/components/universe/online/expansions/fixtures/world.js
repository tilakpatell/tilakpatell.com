// A pack's rules played by hand, for their tests: one pilot's side of it (its
// state, the clock, who's here, the party) with what its steps said kept to
// read, and a table of several of them whose words reach one another as the
// link would pass them (./link.js's gates aren't here: link.test.js has
// those; a pack's read() still is, so nothing crosses a table that the wire
// wouldn't carry).

export const partyOf = (leader, ids, here = ids) => ({ id: 'party1', leader, epoch: 1, members: ids.map((id) => ({ id, name: id.toUpperCase(), present: here.includes(id), where: null, leader: id === leader, you: false })) });

// one pilot: seat(rules, { id, where, party, peers, near }) → { state, ctx(), act(name, …args),
// hear(msg, fromId), tick(), event(e), sent (taken with take()), feed, view() }
export function seat(rules, { id = 'me', where = '/bree', party = null, peers = [], near = null, rand = () => 0.5 } = {}) {
  const s = {
    id,
    where,
    party,
    peers: peers.map((p) => (typeof p === 'string' ? { id: p, name: p.toUpperCase(), where, mate: true, ally: false } : p)),
    near,
    now: 1000,
    state: rules.init(),
    sent: [],
    feed: [],
  };
  s.ctx = () => ({
    now: s.now,
    me: { id: s.id, name: s.id.toUpperCase(), where: s.where },
    peers: s.peers,
    party: s.party && { ...s.party, members: s.party.members.map((m) => ({ ...m, you: m.id === s.id })) },
    rand,
    near: (pid) => (s.near ? s.near(pid) : null),
    sensed: Boolean(s.near),
  });
  s.event = (e) => {
    const out = rules.step(s.state, e, s.ctx());
    const changed = out.state !== s.state;
    s.state = out.state;
    for (const item of out.send ?? []) s.sent.push(item);
    for (const line of out.feed ?? []) s.feed.push(line.text);
    return changed || Boolean(out.send?.length);
  };
  s.act = (name, ...args) => s.event({ type: 'act', name, args });
  s.hear = (data, from) => {
    const msg = rules.read(JSON.parse(JSON.stringify(data)));
    if (!msg) return false;
    return s.event({ type: 'msg', msg, from: s.peers.find((p) => p.id === from) ?? { id: from, name: from.toUpperCase(), where: s.where, mate: true, ally: false } });
  };
  s.tick = () => s.event({ type: 'tick' });
  s.pass = (ms) => {
    s.now += ms;
    return s.tick();
  };
  s.take = () => s.sent.splice(0);
  s.view = () => rules.view(s.state, s.ctx());
  return s;
}

// several seats whose words reach one another: table(rules, seats) → { deliver() (till
// no one has anything left to say), pass(ms) (everyone's clock on, a tick each, then deliver) }
export function table(seats, { lose = () => false } = {}) {
  const deliver = () => {
    for (let round = 0; round < 20; round++) {
      let any = false;
      for (const from of seats) {
        for (const item of from.take()) {
          any = true;
          for (const to of seats) {
            if (to === from || (item.to && item.to !== to.id) || lose(from, to, item)) continue;
            to.hear(item.data, from.id);
          }
        }
      }
      if (!any) return;
    }
    throw new Error('the table never went quiet');
  };
  return {
    deliver,
    pass(ms) {
      for (const s of seats) s.now += ms;
      for (const s of seats) s.tick();
      deliver();
    },
  };
}
