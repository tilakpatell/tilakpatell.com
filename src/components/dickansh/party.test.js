import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { joinParty } from './party';
import { showOf } from './watch';

const keyOf = (n) => webcrypto.subtle.importKey('raw', new Uint8Array(32).fill(n), 'AES-GCM', false, ['encrypt', 'decrypt']);
const ID = 'dQw4w9WgXcQ';

// one room of fakes: what's sent goes to the others, or to the one it's for
function hub() {
  const rooms = new Map();
  const wire = [];
  let n = 0;
  const join = () => {
    const id = `p${(n += 1)}`;
    const acts = {};
    const room = {
      selfId: id,
      onPeerLeave: null,
      makeAction(ns) {
        acts[ns] = {
          onMessage: null,
          send(data, opts) {
            wire.push({ ns, data });
            for (const [other, r] of rooms) if (other !== id && (!opts?.target || opts.target === other)) queueMicrotask(() => r[ns]?.onMessage?.(data, { peerId: id }));
          },
        };
        return acts[ns];
      },
      leave() {
        rooms.delete(id);
      },
    };
    rooms.set(id, acts);
    return room;
  };
  return { join, wire };
}
const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('the hall’s party', () => {
  it('passes what’s on the screen round, sealed', async () => {
    const h = hub();
    const key = await keyOf(1);
    const got = [];
    const a = joinParty({ join: h.join, room: 'r', key, name: 'Bunny' });
    const b = joinParty({ join: h.join, room: 'r', key, name: 'Keshava', onShow: (s) => got.push(s) });
    await settle();
    expect([...a.names().values()]).toEqual(['Keshava']);
    expect([...b.names().values()]).toEqual(['Bunny']);
    const show = showOf(ID, 12, true, Date.now(), 'Bunny');
    a.put(show);
    await settle();
    expect(got).toEqual([show]);
    expect(b.show()).toEqual(show);
    expect(JSON.stringify(h.wire)).not.toContain(ID);
    a.leave();
    b.leave();
  });

  it('says who each walks as, and takes no nonsense for it', async () => {
    const h = hub();
    const key = await keyOf(1);
    let mine = { id: 'rick', look: { body: 'rick', gear: {} } };
    const a = joinParty({ join: h.join, room: 'r', key, name: 'Bunny', me: () => mine });
    const b = joinParty({ join: h.join, room: 'r', key, name: 'Keshava', me: () => ({ id: '<script>', look: null }) });
    await settle();
    expect(b.people().get('Bunny')).toEqual({ who: 'rick', look: { body: 'rick', gear: {} } });
    // (a name that is no one's: drawn as the plain person, not as what it says)
    expect(a.people().size).toBe(0);
    mine = { id: 'jesse', look: null };
    a.hail();
    await settle();
    expect(b.people().get('Bunny')).toEqual({ who: 'jesse', look: null });
    a.leave();
    b.leave();
  });

  it('is a room a place: the hall’s by default, the party’s at Granby Ct apart from it', async () => {
    const rooms = [];
    const join = (opts, id) => {
      rooms.push(id);
      return { selfId: 'p', makeAction: () => ({ send() {} }), leave() {} };
    };
    const key = await keyOf(1);
    joinParty({ join, room: 'h123', key, name: 'Bunny' }).leave();
    joinParty({ join, room: 'h123', key, name: 'Bunny', at: 'granby' }).leave();
    joinParty({ join, room: 'h123', key, name: 'Bunny', at: 'island' }).leave();
    expect(rooms).toEqual(['h123-hall', 'h123-granby', 'h123-island']);
  });

  it('tells a latecomer what’s on', async () => {
    const h = hub();
    const key = await keyOf(1);
    const a = joinParty({ join: h.join, room: 'r', key, name: 'Bunny' });
    const show = showOf(ID, 0, true, Date.now(), 'Bunny');
    a.put(show);
    await settle();
    const late = joinParty({ join: h.join, room: 'r', key, name: 'Srivalli' });
    await settle();
    expect(late.show()).toEqual(show);
    a.leave();
    late.leave();
  });

  it('keeps the later word, and none from a stranger to the key', async () => {
    const h = hub();
    const key = await keyOf(1);
    const a = joinParty({ join: h.join, room: 'r', key, name: 'Bunny' });
    const b = joinParty({ join: h.join, room: 'r', key, name: 'Keshava' });
    const stranger = joinParty({ join: h.join, room: 'r', key: await keyOf(2), name: 'Nobody' });
    await settle();
    const t = Date.now();
    b.put(showOf(ID, 50, false, t, 'Keshava'));
    await settle();
    // (an older word, arriving after: not taken)
    a.put(showOf(ID, 5, true, t - 5000, 'Bunny'));
    stranger.put(showOf(ID, 99, true, t + 1000, 'Nobody'));
    await settle();
    expect(b.show().t).toBe(50);
    expect(stranger.show().t).toBe(99);
    a.leave();
    b.leave();
    stranger.leave();
  });
});
