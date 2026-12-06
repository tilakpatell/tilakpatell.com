// The hall's party: the room everyone in the picture hall shares for what
// isn't where they stand (that's the site's own link, useTravellers): who's
// in, what's on the screen (./watch.js), and the handshakes of their voices
// (lib/voice/mesh.js). The show is sealed with the hall's key (./hall.js's
// roomOf), so only someone who has opened the museum can put a video on, or
// read which one is on; the relays that carry it are public.
//
// joinParty({ join, room, key, name, at, me, onShow, onPeople }) → { show(),
//   put(show), names(), people(), hail(), talk(opts), hush(), voice(), leave() }
// `join(opts, roomId)` is the site's way into a room (universe/shared/room.js);
// `at` is which of the world's places it's the room of: 'hall' (the picture
// hall's, the default) or 'granby' (the party at Granby Ct's, where nothing is
// put on a screen and only who walks as whom is said).
// `me()` is who you walk as just now ({ id, look } of the universe's crew, or
// null), said with your name in each hello; hail() says it again at once (a
// change of figure). names() is who's in, id → name; people() is the same
// by name → { who, look }, for drawing each as who they are; talk() asks for
// the microphone and joins the voices (it rejects if that's refused),
// hush() leaves them.

import { openWith, sealFor, startVoice } from '../../lib/voice/mesh';
import { lookOffWire } from './crew';
import { fresher, valid } from './watch';

const APP = 'tilakpatel-portfolio-towns'; // (the walkable worlds' own, so this room is one more of theirs)
const HELLO_MS = 5000;

const WHO = /^[a-z0-9-]{1,24}$/;

export function joinParty({ join, room, key, name, at = 'hall', me = () => null, onShow = () => {}, onPeople = () => {}, now = Date.now }) {
  const link = join({ appId: APP }, `${room}-${at}`);
  const hi = link.makeAction('hi');
  const reel = link.makeAction('w');
  const names = new Map();
  const figures = new Map(); // id → { who, look }
  const hello = () => {
    const mine = me();
    return mine?.id ? { n: name, w: mine.id, l: mine.look ?? null } : name;
  };
  let show = null;
  let voice = null;
  let left = false;

  const say = async (to) => {
    if (!show || left) return;
    const sealed = await sealFor(key, show);
    if (!left) reel.send(sealed, to ? { target: to } : undefined);
  };
  hi.onMessage = (said, { peerId }) => {
    const met = names.has(peerId);
    const n = typeof said === 'string' ? said : said?.n;
    const was = figures.get(peerId);
    const fig = typeof said?.w === 'string' && WHO.test(said.w) ? { who: said.w, look: lookOffWire(said.l) } : null;
    names.set(peerId, typeof n === 'string' && n ? n.slice(0, 40) : 'Friend');
    if (fig) figures.set(peerId, fig);
    if (!met || JSON.stringify(was ?? null) !== JSON.stringify(fig ?? was ?? null)) onPeople();
    if (met) return;
    // (someone new: they hear of you and of what's on at once, not at the next beat)
    hi.send(hello(), { target: peerId });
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
    figures.delete(id);
    if (names.delete(id)) onPeople();
  };
  hi.send(hello());
  const beat = setInterval(() => hi.send(hello()), HELLO_MS);

  return {
    selfId: link.selfId,
    show: () => show,
    // your own word on what's showing: yours at once, and round the room
    put(next) {
      show = next;
      say();
    },
    names: () => new Map(names),
    people: () => new Map([...figures].map(([id, fig]) => [names.get(id), fig])),
    hail: () => !left && hi.send(hello()),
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
