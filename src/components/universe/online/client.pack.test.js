// Another pilot's hunters, read against where that pilot was last seen
// (kept apart from client.test.js, which is at its size): a pack out in the
// endless universe comes in whole, and a hunter nowhere near its pilot is
// no hunter of theirs.
import { describe, expect, it } from 'vitest';
import { createClient } from './client';
import { PACK_NEAR, writePack, writePose } from './protocol';

const flush = () => new Promise((r) => setTimeout(r, 0));
const ship = (x, y, z) => ({ x, y, z, heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0 });

// a client, and a pilot ('A') with none, saying whatever the test likes to it
async function heard() {
  const actions = {};
  const room = {
    onPeerJoin: null,
    onPeerLeave: null,
    makeAction(ns) {
      actions[ns] = { onMessage: null, send: () => Promise.resolve() };
      return actions[ns];
    },
    leave: () => Promise.resolve(),
  };
  let t = 1000;
  const me = createClient({ name: 'Rick', kind: 'cruiser', load: () => Promise.resolve({ selfId: 'B', joinRoom: () => room }), now: () => t });
  await flush();
  room.onPeerJoin('A');
  const say = (ns, data) => actions[ns].onMessage(JSON.parse(JSON.stringify(data)), { peerId: 'A' });
  say('hi', { n: 'Han', k: 'falcon', w: '/universe' });
  return { me, say, tick: (ms) => (t += ms), pack: () => me.peers.get('A').hunters };
}

describe('another pilot’s hunters, out in the endless universe', () => {
  const far = [1.2e8, 4e7, -3e7];
  const hunter = (id, dx, dy = 0) => [id, 'tie', far[0] + dx, far[1] + dy, far[2], 0, 0, 0, 1];

  it('takes their pack whole, however far out they are', async () => {
    const { say, pack } = await heard();
    say('pose', writePose(ship(...far)));
    say('pack', writePack([hunter(3, 20), hunter(4, -300, 40)]));
    expect(pack().list.map((h) => [h.id, h.x, h.y, h.z])).toEqual([
      [3, far[0] + 20, far[1], far[2]],
      [4, far[0] - 300, far[1] + 40, far[2]],
    ]);
  });

  it('leaves out a hunter nowhere near where its pilot was last seen', async () => {
    const { say, tick, pack } = await heard();
    say('pose', writePose(ship(...far)));
    say('pack', writePack([hunter(3, 20), hunter(4, PACK_NEAR + 1000)]));
    expect(pack().list.map((h) => h.id)).toEqual([3]);
    // none near them at all: none are theirs, so none are drawn
    tick(250);
    say('pack', writePack([hunter(4, PACK_NEAR + 1000)]));
    expect(pack()).toBeNull();
  });

  it('takes a pack before any pose as it comes (nothing yet to read it against)', async () => {
    const { say, pack } = await heard();
    say('pack', writePack([hunter(3, PACK_NEAR + 1000)]));
    expect(pack().list).toHaveLength(1);
  });
});
