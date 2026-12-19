import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import { barkOf } from './commsBarks';
import { createCadence, outranks } from '../../lib/npc/cadence';
import { speakerFor } from './speakers';
import { playClip, playFile } from '../../lib/clips';
import { useMouth } from '../../lib/mouth';
import { preloadVoiced, voiceOf, voicedSrc } from '../../lib/voiced';
import { soundOn, voicesOn } from '../../lib/audio';
import { shipSound } from './uniqueSounds';
import { abilitySound, alarmSound, arrivalSound, boomSound, boostSound, bumpSound, crashSound, drySound, fallSound, fireSound, flareSound, flybySound, gadgetSound, gunSound, hitSound, impactSound, interdictSound, jumpSound, launchSound, popSound, portalSound, powerSound, respawnSound, riftSound, shieldSound, speak, switchSound } from './sounds';
import { destroyedSound, hunterShotSound, shieldHitSound, shipDownSound, warmFight } from './fightSounds';
import { RiBroadcastLine } from 'react-icons/ri';
import Face from './Faces';
import { WEAPONS } from './weaponTable';
import { thud } from '../../lib/sfx';
import { createImpacts } from '../../lib/impact';
import { fightNow, writeCaption } from '../../runtime/hud/flight/caption.js';
import { fightState, onFightState } from '../../runtime/hud/fightState.js';
import { shows as fightShows } from '../../runtime/hud/presence.js';

// The ship's comms: what the crew says as you fly, one line at a time with
// the speaker's face and voice (their own recording where the line has one,
// else the line made in their voice where that's been generated (lib/voiced.js),
// else their blips), the face's mouth and a meter by their name moving with it,
// in a card at the map's top left, under its corner button (universe.css): the
// panel opening or going never moves it. Reaching a world for the first time this
// visit plays its sound bite and then the crew's exchange about it;
// launching, boosting, bumping into things and reaching the edge get a line
// now and then (not every time); a crash (into a planet too fast), the
// black hole's pull, falling into it (a one-way trip: the page goes on to
// what's beyond it), sitting still a while and flying into the sun get one of their own,
// and so does
// traffic going past and a ship shot down. Hunters coming after you, their
// hits, your shields running low, being shot down, getting away or shooting
// the lot down, the director's set pieces and the first sight of each of
// deep space's wonders all get theirs too, and so do the ship's powers
// (shipPowers.js: the big one always, the other now and then). Shots are
// just sound. Which line an event gets, and how much it matters, is
// commsBarks.js's; whether it's said is the cast's cadence (lib/npc/cadence.js):
// chatter (a hit, a kill, a boost) only into a quiet of 20 s, the same words
// not again for four minutes and then longer, and never over news or an alert.
// The page hands events over through `control.current.handle(event)`, or an
// exchange of its own making as `{ type: 'lines', lines, priority? }`.

// a bump's thud by how hard it was (the event's force, ship.js), on the hit law (lib/impact.js)
const BUMPS = createImpacts();

const OUT_MS = 220; // the line's fade off (universe.css's .universe-line[data-out])

export default function Comms({ crew, reduced, control }) {
  const [line, setLine] = useState(null); // { who, text, n }
  const queue = useRef([]);
  const busy = useRef(false);
  const said = useRef(new Set()); // what's been said this visit
  const cadence = useRef(createCadence()); // how often (lib/npc/cadence.js)
  const playing = useRef(null); // the priority of what's being said
  const lastSound = useRef({});
  const timer = useRef(0);
  const alive = useRef(true);
  const n = useRef(0);
  const box = useRef(null);
  const cap = useRef(null); // (the voice line in a fight: a caption written through here, no commit; runtime/hud/flight/caption.js)

  useEffect(() => {
    alive.current = true;
    // The first line can play as the veil lifts. Start its shared index
    // with the comms panel, while the system is being made.
    if (soundOn() && voicesOn()) preloadVoiced();
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  // a new crew starts fresh
  useEffect(() => {
    queue.current = [];
    said.current = new Set();
    cadence.current = createCadence();
    playing.current = null;
    clearTimeout(timer.current);
    busy.current = false;
    setLine(null);
  }, [crew]);

  const wait = (ms) =>
    new Promise((r) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(r, ms);
    });

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.length && alive.current) {
      const { l: said, meta } = queue.current.shift();
      // (chatter whose moment passed while it waited isn't said; an exchange once begun goes on)
      if (!meta.begun && !cadence.current.fresh(meta)) continue;
      meta.begun = true;
      playing.current = meta.priority;
      const [who, text, clip] = said;
      const speaker = speakerFor(said, crew);
      if (!speaker) continue;
      n.current += 1;
      const fight = fightNow(); // (the faces away: a caption, written, the card gone if one is up; else the card)
      if (fight) {
        writeCaption(cap.current, { name: speaker.name, color: speaker.color, text });
        setLine((l) => (l ? null : l));
      } else {
        writeCaption(cap.current, null);
        setLine({ who, text, n: n.current, speaker });
      }
      const least = clip ? 1200 + text.length * 32 : 1500 + text.length * 42; // time to read it
      const started = performance.now();
      // their own voice: the recording, or the line made in their voice (a
      // caller on the radio's: speakers.js), when nobody else is talking
      // (lib/speech.js: it waits its turn, and isn't said if it waits too long)
      const aloud = { voice: true, mode: 'queue', tag: 'comms' };
      // (with sound or voices off, nothing's heard: no recording fetched, the line read for its time)
      const heard = soundOn() && voicesOn();
      let h = clip && heard ? await playClip(clip, aloud) : null;
      const voice = voiceOf(speaker.voiced ?? who);
      if (!h && voice && heard) {
        const src = await voicedSrc(voice, text);
        if (src && alive.current) h = await playFile(src, aloud);
      }
      if (h) {
        // the line stays up while it plays
        await Promise.race([h.ended, new Promise((r) => setTimeout(r, Math.max(7000, h.length * 1000 + 500)))]);
        await wait(Math.max(300, least - (performance.now() - started)));
      } else await wait(Math.max(speaker.voice ? speak(speaker.voice, text) : 0, least));
    }
    if (alive.current) {
      await wait(400);
      // (it fades off rather than blinking out, unless something's been said meanwhile)
      if (!queue.current.length && alive.current) {
        setLine((l) => (l ? { ...l, out: true } : l));
        await wait(reduced ? 0 : OUT_MS);
        if (!queue.current.length && alive.current) {
          setLine((l) => (l ? null : l));
          writeCaption(cap.current, null);
        }
      }
    }
    busy.current = false;
    playing.current = null;
    if (queue.current.length && alive.current) run();
  };

  // An exchange on the queue, its lines stamped with its priority and its
  // moment (cadence.js's stamp): an alert or news replaces what's waiting,
  // `after` waits its turn behind what's being said (a character's news,
  // after their hello), and chatter is said only into a quiet.
  const say = (exchange, { priority = 'news', after = false } = {}) => {
    if (!exchange?.length) return;
    const meta = cadence.current.stamp(exchange, priority);
    const lines = exchange.map((l) => ({ l, meta }));
    if (after) queue.current.push(...lines);
    else if (!busy.current || outranks(priority, playing.current)) {
      queue.current = lines;
      playing.current = priority;
    } else return;
    run();
  };

  const soundOnce = (kind, ms, now) => {
    if (now - (lastSound.current[kind] ?? -Infinity) < ms) return false;
    lastSound.current[kind] = now;
    return true;
  };

  // each event's sound (the lines are barkOf's: commsBarks.js)
  const sounds = (e, now) => {
    if (e.type === 'boost') {
      if (soundOnce('boost', 1200, now)) boostSound(crew?.id, e.first);
    } else if (e.type === 'bump') {
      if (soundOnce('bump', 500, now)) bumpSound();
      const r = e.force > 0 ? BUMPS.hit(e.force, e.id ?? 'bump') : null;
      if (r) thud({ gain: r.gain, pitch: r.pitch });
    } else if (e.type === 'crash' && e.swallowed) fallSound();
    else if (e.type === 'crash') crashSound(e.loud ?? 1); // (louder the faster it went in: ship.js's crashLoud)
    else if (e.type === 'respawn') respawnSound(crew?.id);
    else if (e.type === 'traffic') flybySound(e.kind);
    else if (e.type === 'kill') shipDownSound(e.kind); // (a film explosion: fightSounds.js)
    else if (e.type === 'fire') {
      // on foot, the gun in hand (yours, or your crewmate's further off); in the ship, its guns
      if (e.gun) {
        if (soundOnce(e.soft ? 'mateFire' : 'fire', 90, now)) gunSound(e.gun, { soft: e.soft });
      } else if (WEAPONS[e.weapon]?.unique) shipSound(e.weapon, 'fire'); // (the skill tree's four: uniqueSounds.js)
      else if (WEAPONS[e.weapon]?.heavy) launchSound(crew?.id); // (any ordnance rack's round)
      else if (soundOnce('fire', 150, now)) fireSound(crew?.id);
    } else if (e.type === 'unique') {
      if (soundOnce(`unique:${e.what}`, 90, now)) shipSound(e.id, e.what); // (a seismic ring, a cluster's burst, an arc: uniqueArms.js)
    } else if (e.type === 'impact') {
      if (soundOnce('impact', 70, now)) impactSound(e.near);
    } else if (e.type === 'weapon') switchSound();
    else if (e.type === 'dry') {
      if (soundOnce('dry', 300, now)) drySound();
    } else if (e.type === 'boom') {
      if (soundOnce('boom', 120, now)) boomSound(e.big);
    } else if (e.type === 'siege') {
      // the Citadel's siege (siege.js), as it goes
      if (e.what === 'shielded' || e.what === 'deflected') {
        if (soundOnce('shield', 200, now)) shieldSound();
      } else if (e.what === 'gen' && e.near) boomSound(true);
      else if (e.what === 'down' && e.near) crashSound();
      else if (e.what === 'rebuilt' && e.near) portalSound();
    } else if (e.type === 'interdicted') interdictSound();
    else if (e.type === 'hunted') {
      if (e.faction === 'council') portalSound();
      warmFight(crew?.id, e.faction, e.kinds);
    } else if (e.type === 'shot') {
      if (soundOnce('shot', 90, now)) hunterShotSound(e.faction, e.kind, e.volley); // (its ship's cannon, its side's, a capital's turbolasers, or the zap)
    } else if (e.type === 'laser') {
      if (soundOnce('hit', 120, now)) shieldHitSound();
    } else if (e.type === 'shields') alarmSound();
    else if (e.type === 'destroyed') destroyedSound();
    else if (e.type === 'event') {
      if (e.id === 'destroyer') jumpSound();
      else if (e.id === 'flare') flareSound();
      else if (e.id === 'rift') riftSound();
      else if (e.id === 'portalgun') fireSound('cruiser'); // (Rick's portal gun, the real one: gunPortal.js)
      else if (e.id === 'riftodd') popSound(); // (something out of the Curve Rift's portal: oddityScene.js)
      if (e.id === 'leave') jumpSound(true);
    } else if (e.type === 'foot') {
      if (e.id === 'portal') {
        // the portal gun's kill: the swirl as it opens, a snap as it shuts
        if (e.ev === 'open') portalSound();
        else popSound();
      } else if (e.id === 'freeze' || e.id === 'shrink') gadgetSound(e.id, e.ev); // (the shatter; the squeak and the pop)
      else if (e.id === 'gadget') switchSound();
      else if (e.id === 'kill') {
        if (e.how === 'freeze' || e.how === 'shrink') gadgetSound(e.how, 'hit');
        else if (e.how !== 'portal') popSound();
      } else if (e.id === 'hurt') {
        if (soundOnce('hit', 120, now)) hitSound();
      } else if (e.id === 'locked') {
        if (soundOnce('locked', 300, now)) switchSound(); // (too hot to fire: a click, till it's vented or cools)
      } else if (e.id === 'ability') abilitySound(e.kind); // (G or V: the crew member's own, footAbilityPlay.js)
      else if (e.id === 'boom') boomSound(e.near > 0.6); // (a thrown charge going off)
      else if (e.id === 'vent') switchSound();
    } else if (e.type === 'sector') portalSound(); // (through a portal into another sector of the map: portals.js)
    else if (e.type === 'power') {
      // (a chime for the big one charged, not for the other's every cooldown; Chewie's shots not on top of each other)
      if ((e.what !== 'ready' || e.slot === 'ultimate') && (e.what !== 'shot' || soundOnce('power', 90, now))) powerSound(e.id, e.what);
    }
  };

  // a line, if the cast's cadence says so (lib/npc/cadence.js): spaced,
  // varied, in its moment, and never chatter over what matters more
  const bark = (ask) => {
    if (!ask) return;
    if (!ask.after && busy.current && !outranks(ask.priority, playing.current)) return;
    const lines = cadence.current.ask(ask);
    if (lines) say(lines, { priority: ask.priority, after: ask.after });
  };

  useImperativeHandle(
    control,
    () => ({
      async handle(e) {
        const now = performance.now();
        sounds(e, now);
        const first = e.type === 'arrive' && !said.current.has(`arrive:${e.id}`);
        const ask = barkOf(e, crew, said.current); // (marks what's said once, so a second arrival waits for nothing)
        // (a world reached for the first time this visit: its sound bite first, then the crew)
        if (first) await arrivalSound(e.id);
        if (alive.current) bark(ask);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [crew],
  );

  const fState = useSyncExternalStore(onFightState, fightState, fightState);
  const calmFace = fightShows('faces', fState);
  const speaker = line?.speaker ?? null;
  useMouth(box, Boolean(speaker) && !line.out && calmFace, reduced);
  // the line's height, for what sits under it at the top of the map (the
  // fly-past pill, the siege banner: universe.css), so a two-line message
  // pushes them down instead of covering them
  useEffect(() => {
    const el = box.current;
    const page = el?.parentElement;
    if (!el || !page || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => page.style.setProperty('--comms-h', `${Math.round(el.offsetHeight)}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      page.style.removeProperty('--comms-h');
    };
  }, []);
  // Bare shadowed Voice (the game UI's design, §7.4): no boxed card over the 3D picture;
  // round 40 px face visible in calm/alert and hidden in fight/critical; speaker name in
  // skin accent and shadowed subtitle line underneath.
  return (
    <div ref={box} className="universe-comms" aria-live="polite" data-motion={reduced ? undefined : ''}>
      <p ref={cap} className="universe-caption" hidden>
        <span className="universe-caption-who" /> <span className="universe-caption-said" />
      </p>
      {speaker && (
        <p key={line.n} className="universe-line" style={{ '--who': speaker.color }} data-out={line.out ? '' : undefined} data-calm={calmFace || undefined}>
          {calmFace && (
            <span className="universe-portrait" aria-hidden="true">
              <Face who={line.who} className="universe-face" fallback={<RiBroadcastLine className="universe-face universe-face-radio" />} />
            </span>
          )}
          <span className="universe-line-body">
            <span className="universe-line-head">
              <span className="universe-who">{speaker.name}</span>
            </span>
            <span className="universe-said">{line.text}</span>
          </span>
        </p>
      )}
    </div>
  );
}
