import { afterEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { openWith, sealFor, startVoice } from './mesh';

const keyOf = (n) => webcrypto.subtle.importKey('raw', new Uint8Array(32).fill(n), 'AES-GCM', false, ['encrypt', 'decrypt']);

// a room's worth of fakes: what one says, the others hear (or the one it's for)
function hub() {
  const rooms = new Map();
  const wire = [];
  return {
    wire,
    join(id) {
      const acts = {};
      const room = {
        selfId: id,
        onPeerLeave: null,
        left: false,
        makeAction(ns) {
          const a = {
            onMessage: null,
            send(data, opts) {
              wire.push({ ns, data, from: id, to: opts?.target ?? null });
              for (const [other, r] of rooms) if (other !== id && (!opts?.target || opts.target === other)) queueMicrotask(() => r.acts[ns]?.onMessage?.(data, { peerId: id }));
              return Promise.resolve();
            },
          };
          acts[ns] = a;
          return a;
        },
        leave() {
          room.left = true;
          rooms.delete(id);
        },
        acts,
      };
      rooms.set(id, room);
      return room;
    },
  };
}

class FakeRTC {
  static made = [];
  constructor() {
    this.iceGatheringState = 'complete';
    this.connectionState = 'new';
    this.localDescription = null;
    this.remoteDescription = null;
    this.tracks = [];
    this.closed = false;
    FakeRTC.made.push(this);
  }
  addTrack(t) {
    this.tracks.push(t);
  }
  async createOffer() {
    return { type: 'offer', sdp: 'v=0 offer c=IN IP4 203.0.113.7' };
  }
  async createAnswer() {
    return { type: 'answer', sdp: 'v=0 answer c=IN IP4 198.51.100.9' };
  }
  async setLocalDescription(d) {
    this.localDescription = d;
  }
  async setRemoteDescription(d) {
    this.remoteDescription = d;
  }
  close() {
    this.closed = true;
  }
}

const mic = () => {
  const track = { enabled: true, stopped: false, stop: () => (track.stopped = true) };
  return { track, media: { getUserMedia: async () => ({ getTracks: () => [track] }) } };
};
// a stream as loud as it says it is
const hear = (stream) => ({ level: () => stream.level ?? 0, stop() {} });
const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(() => {
  FakeRTC.made.length = 0;
  vi.useRealTimers();
});

describe('voice between a room’s people', () => {
  it('seals what it sends: opened by the room’s key, by no other', async () => {
    const [key, other] = await Promise.all([keyOf(1), keyOf(2)]);
    const sealed = await sealFor(key, { t: 'o', sdp: 'v=0' });
    expect(sealed).not.toContain('v=0');
    expect(await openWith(key, sealed)).toEqual({ t: 'o', sdp: 'v=0' });
    expect(await openWith(other, sealed)).toBe(null);
    expect(await openWith(key, 'not sealed')).toBe(null);
  });

  it('has the one whose id sorts first call, and the other answer', async () => {
    const h = hub();
    const key = await keyOf(1);
    const a = await startVoice({ room: h.join('aaa'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    const b = await startVoice({ room: h.join('bbb'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    await settle();
    expect(FakeRTC.made).toHaveLength(2);
    const [caller, answerer] = FakeRTC.made;
    expect(caller.localDescription.type).toBe('offer');
    expect(caller.remoteDescription.type).toBe('answer');
    expect(answerer.remoteDescription.type).toBe('offer');
    expect(answerer.localDescription.type).toBe('answer');
    expect(a.peers()).toEqual([{ id: 'bbb', state: 'calling' }]);
    expect(b.peers()).toEqual([{ id: 'aaa', state: 'calling' }]);
    caller.connectionState = 'connected';
    caller.onconnectionstatechange();
    expect(a.peers()).toEqual([{ id: 'bbb', state: 'on' }]);
    a.leave();
    b.leave();
  });

  it('puts no address on the wire in the clear', async () => {
    const h = hub();
    const key = await keyOf(1);
    const a = await startVoice({ room: h.join('aaa'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    const b = await startVoice({ room: h.join('bbb'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    await settle();
    const said = JSON.stringify(h.wire);
    expect(h.wire.some((m) => m.ns === 'vs')).toBe(true);
    expect(said).not.toMatch(/203\.0\.113|198\.51\.100|v=0/);
    for (const m of h.wire.filter((x) => x.ns === 'vs')) expect(m.to).not.toBe(null);
    a.leave();
    b.leave();
  });

  it('never takes up with someone holding another key', async () => {
    const h = hub();
    const a = await startVoice({ room: h.join('aaa'), key: await keyOf(1), media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    const b = await startVoice({ room: h.join('bbb'), key: await keyOf(2), media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    await settle();
    // (the caller's offer goes out, and is never opened or answered)
    expect(FakeRTC.made).toHaveLength(1);
    expect(FakeRTC.made[0].remoteDescription).toBe(null);
    expect(b.peers()).toEqual([]);
    a.leave();
    b.leave();
  });

  it('mutes the microphone, and gives it back on leaving', async () => {
    const h = hub();
    const m = mic();
    const room = h.join('aaa');
    const v = await startVoice({ room, key: await keyOf(1), media: m.media, RTC: FakeRTC, play: () => () => {}, hear });
    v.mute(true);
    expect(m.track.enabled).toBe(false);
    expect(v.muted()).toBe(true);
    v.mute(false);
    expect(m.track.enabled).toBe(true);
    v.leave();
    expect(m.track.stopped).toBe(true);
    // (the room is whoever joined it's to leave)
    expect(room.left).toBe(false);
  });

  it('says who is talking, and not you while muted', async () => {
    const h = hub();
    const key = await keyOf(1);
    const m = mic();
    const stream = { getTracks: () => [m.track], level: 0.2 };
    const a = await startVoice({ room: h.join('aaa'), key, media: { getUserMedia: async () => stream }, RTC: FakeRTC, play: () => () => {}, hear });
    const b = await startVoice({ room: h.join('bbb'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    await settle();
    expect(a.loud()).toEqual(['me']);
    a.mute(true);
    expect(a.loud()).toEqual([]);
    // (their voice lands on the line: heard, and loud)
    const theirs = FakeRTC.made[0];
    theirs.ontrack({ streams: [{ level: 0.3 }], receiver: { jitterBufferTarget: 500 } });
    expect(a.loud()).toEqual(['bbb']);
    a.leave();
    b.leave();
  });

  it('closes a line when its end goes, and says no without a microphone', async () => {
    const h = hub();
    const key = await keyOf(1);
    const roomA = h.join('aaa');
    const a = await startVoice({ room: roomA, key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    const b = await startVoice({ room: h.join('bbb'), key, media: mic().media, RTC: FakeRTC, play: () => () => {}, hear });
    await settle();
    roomA.onPeerLeave('bbb');
    expect(a.peers()).toEqual([]);
    expect(FakeRTC.made[0].closed).toBe(true);
    a.leave();
    b.leave();
    await expect(startVoice({ room: h.join('ccc'), key, media: { getUserMedia: async () => Promise.reject(new Error('denied')) }, RTC: FakeRTC, hear })).rejects.toThrow('denied');
  });
});
