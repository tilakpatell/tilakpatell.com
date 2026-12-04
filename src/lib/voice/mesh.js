// Voice between the few people in one room: every pair talks straight to
// each other (WebRTC), nothing by way of a server and nothing kept. The
// room (the site's own, universe/shared/room.js) carries only the
// handshake, and that sealed with a key the room's people share, since a
// handshake names each side's addresses and the relays are public.
//
// startVoice({ room, key, media, RTC, iceServers, play, hear, onChange, max }) →
//   Promise<{ selfId, peers(), muted(), mute(on), loud(), leave() }>
// It asks for the microphone first and rejects if that's refused, so it's
// only ever called from a press that says so. `room` is a joined room
// ({ selfId, makeAction, onPeerLeave }), the caller's to leave; `key` an
// AES-GCM CryptoKey; `play(stream, id)` → a stop function (the page's
// <audio>, a test's own); `hear(stream)` → { level(), stop() }, how loud a
// stream is just now (0…1), for loud(): the ids talking, 'me' for yourself.
// What's heard is played as soon as it lands (no waiting to smooth it), the
// one voice channel put ahead of whatever else the line carries.
// Of any two, the one whose id sorts first calls and the other answers, so
// both never call at once. peers() is [{ id, state: 'calling' | 'on' }].

import { ICE_SERVERS } from '../stream/protocol';

export const MAX_VOICES = 6; // a mesh: each one more is a line to everyone
const HELLO_MS = 4000;
const GATHER_MS = 2500; // waited for the addresses before the handshake goes
const STALE_MS = 20000; // a call that hasn't taken by now is made again (a slow phone needs most of this)
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
const LOUD = 0.045; // of full scale: talking, not breathing

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function sealFor(key, value, subtle = globalThis.crypto.subtle) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return b64(out);
}

// (null for anything not sealed with this key: someone outside the room's people)
export async function openWith(key, text, subtle = globalThis.crypto.subtle) {
  try {
    const raw = unb64(text);
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null;
  }
}

function playOn(stream) {
  const el = new Audio();
  el.autoplay = true;
  el.srcObject = stream;
  el.play?.().catch(() => {});
  return () => {
    el.pause();
    el.srcObject = null;
  };
}

// how loud a stream is: the root mean square of a short window of it
function hearWith(stream) {
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctx) return { level: () => 0, stop() {} };
  const ctx = (hearWith.ctx ??= new Ctx({ latencyHint: 'interactive' }));
  ctx.resume?.().catch(() => {});
  const src = ctx.createMediaStreamSource(stream);
  const ear = ctx.createAnalyser();
  ear.fftSize = 512;
  src.connect(ear);
  const buf = new Float32Array(ear.fftSize);
  return {
    level() {
      ear.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      return Math.sqrt(sum / buf.length);
    },
    stop: () => src.disconnect(),
  };
}

// the addresses gathered, or long enough waited for them
const gathered = (pc) =>
  new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, GATHER_MS);
    pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && done();
  });

export async function startVoice({ room, key, media = globalThis.navigator?.mediaDevices, RTC = globalThis.RTCPeerConnection, iceServers = ICE_SERVERS, play = playOn, hear = hearWith, onChange = () => {}, max = MAX_VOICES }) {
  if (!media?.getUserMedia || !RTC) throw new Error('no voice here');
  const mic = await media.getUserMedia({ audio: AUDIO });
  const self = room.selfId;
  const lines = new Map(); // id → { pc, state, stop, ear, at }
  const mine = hear(mic);
  const hello = room.makeAction('vh');
  const signal = room.makeAction('vs');
  let left = false;
  let quiet = false;

  const changed = () => !left && onChange();
  const drop = (id) => {
    const line = lines.get(id);
    if (!line) return;
    lines.delete(id);
    line.stop?.();
    line.ear?.stop();
    line.pc.onconnectionstatechange = null;
    line.pc.ontrack = null;
    line.pc.close();
    changed();
  };
  // the voice ahead of anything else the line carries
  const first = (sender) => {
    try {
      const p = sender?.getParameters?.();
      if (!p?.encodings?.length) return;
      p.encodings[0].priority = 'high';
      p.encodings[0].networkPriority = 'high';
      sender.setParameters(p)?.catch?.(() => {});
    } catch {
      /* as it was, then */
    }
  };
  const open = (id) => {
    const pc = new RTC({ iceServers });
    const line = { pc, state: 'calling', stop: null, ear: null, at: Date.now() };
    lines.set(id, line);
    for (const track of mic.getTracks()) first(pc.addTrack(track, mic));
    pc.ontrack = (e) => {
      // (played the moment it lands: a talk, not a broadcast)
      if (e.receiver) {
        if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0;
        else if ('playoutDelayHint' in e.receiver) e.receiver.playoutDelayHint = 0;
      }
      const stream = e.streams?.[0] ?? new MediaStream([e.track]);
      line.stop?.();
      line.ear?.stop();
      line.stop = play(stream, id);
      line.ear = hear(stream);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        line.state = 'on';
        changed();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(id);
    };
    changed();
    return line;
  };
  const send = async (id, value) => !left && signal.send(await sealFor(key, value), { target: id });
  const call = async (id) => {
    const { pc } = open(id);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (lines.get(id)?.pc === pc) await send(id, { t: 'o', sdp: pc.localDescription.sdp });
  };
  // someone's here: the one whose id sorts first calls
  const met = (id) => {
    if (left || id === self || typeof id !== 'string') return;
    const line = lines.get(id);
    // (a call that never took: made again, but not while it may yet take, or it never would)
    if (line && line.state === 'calling' && Date.now() - line.at > STALE_MS) drop(id);
    if (lines.has(id) || lines.size >= max) return;
    if (self < id) call(id).catch(() => drop(id));
    else hello.send(1, { target: id }); // (so they know to call)
  };

  hello.onMessage = (_, { peerId }) => met(peerId);
  signal.onMessage = async (data, { peerId }) => {
    if (left || typeof data !== 'string' || peerId === self) return;
    const msg = await openWith(key, data);
    if (left || !msg || typeof msg.sdp !== 'string') return;
    try {
      if (msg.t === 'o' && peerId < self) {
        // (a new call from them replaces whatever line there was)
        drop(peerId);
        if (lines.size >= max) return;
        const { pc } = open(peerId);
        await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        if (lines.get(peerId)?.pc === pc) await send(peerId, { t: 'a', sdp: pc.localDescription.sdp });
      } else if (msg.t === 'a' && self < peerId) {
        const line = lines.get(peerId);
        if (line && !line.pc.remoteDescription) await line.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
      }
    } catch {
      drop(peerId);
    }
  };
  const before = room.onPeerLeave;
  room.onPeerLeave = (id) => {
    before?.(id);
    drop(id);
  };
  hello.send(1);
  const beat = setInterval(() => hello.send(1), HELLO_MS);

  return {
    selfId: self,
    peers: () => [...lines].map(([id, line]) => ({ id, state: line.state })),
    muted: () => quiet,
    loud: () => [...(!quiet && mine.level() > LOUD ? ['me'] : []), ...[...lines].filter(([, line]) => line.ear && line.ear.level() > LOUD).map(([id]) => id)],
    mute(on) {
      quiet = Boolean(on);
      for (const track of mic.getTracks()) track.enabled = !quiet;
      changed();
    },
    leave() {
      if (left) return;
      clearInterval(beat);
      for (const id of [...lines.keys()]) drop(id);
      left = true;
      mine.stop();
      for (const track of mic.getTracks()) track.stop();
      room.onPeerLeave = before ?? null;
    },
  };
}
