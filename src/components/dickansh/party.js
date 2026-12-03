// The hall's party: the room everyone in the picture hall shares for what
// isn't where they stand (that's the site's own link, useTravellers): who's
// in, what's on the screen (./watch.js), and the handshakes of their voices
// (lib/voice/mesh.js). The show is sealed with the hall's key (./hall.js's
// roomOf), so only someone who has opened the museum can put a video on, or
// read which one is on; the relays that carry it are public.
//
// joinParty({ join, room, key, name, onShow, onPeople }) → { show(), put(show),
//   names(), talk(opts), hush(), voice(), leave() }
// `join(opts, roomId)` is the site's way into a room (universe/shared/room.js).
// names() is who's in, id → name; talk() asks for the microphone and joins
// the voices (it rejects if that's refused), hush() leaves them.

import { openWith, sealFor, startVoice } from '../../lib/voice/mesh';
import { fresher, valid } from './watch';

const APP = 'tilakpatel-portfolio-towns'; // (the walkable worlds' own, so this room is one more of theirs)
const HELLO_MS = 5000;

export function joinParty({ join, room, key, name, onShow = () => {}, onPeople = () => {}, now = Date.now }) {
  const link = join({ appId: APP }, `${room}-hall`);
  const hi = link.makeAction('hi');
  const reel = link.makeAction('w');
  const names = new Map();
  let show = null;
  let voice = null;
  let left = false;

  const say = async (to) => {
    if (!show || left) return;
    const sealed = await sealFor(key, show);
    if (!left) reel.send(sealed, to ? { target: to } : undefined);
  };
  hi.onMessage = (n, { peerId }) => {
    const met = names.has(peerId);
    names.set(peerId, typeof n === 'string' && n ? n.slice(0, 40) : 'Friend');
    if (met) return;
    onPeople();
    // (someone new: they hear of you and of what's on at once, not at the next beat)
    hi.send(name, { target: peerId });
    say(peerId);
  };
  reel.onMessage = async (data) => {
    if (typeof data !== 'string') return;
    const next = await openWith(key, data);
    if (left || !valid(next, now()) || !fresher(next, show)) return;
    show = next;
    onShow(show);
  };
  link.onPeerLeave = (id) => {
    if (names.delete(id)) onPeople();
  };
  hi.send(name);
  const beat = setInterval(() => hi.send(name), HELLO_MS);

  return {
    selfId: link.selfId,
    show: () => show,
    // your own word on what's showing: yours at once, and round the room
    put(next) {
      show = next;
      say();
    },
    names: () => new Map(names),
    async talk(opts) {
      voice?.leave();
      voice = await startVoice({ room: link, key, ...opts });
      if (left) {
        voice.leave();
        voice = null;
      }
      return voice;
    },
    hush() {
      voice?.leave();
      voice = null;
    },
    voice: () => voice,
    leave() {
      if (left) return;
      left = true;
      clearInterval(beat);
      voice?.leave();
      voice = null;
      link.leave?.();
    },
  };
}
