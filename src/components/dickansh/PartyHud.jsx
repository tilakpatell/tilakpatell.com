import { useCallback, useEffect, useRef, useState } from 'react';
import { RiArrowLeftLine, RiArrowUpDoubleLine, RiCloseLine, RiCompass3Line, RiCupLine, RiDoorOpenLine, RiEyeLine, RiEyeOffLine, RiFilmLine, RiFireLine, RiFootprintLine, RiGamepadLine, RiGroupLine, RiMagicLine, RiMapPin2Line, RiMegaphoneLine, RiMoreFill, RiMovie2Line, RiPlayList2Line, RiRestartLine, RiRestaurantLine, RiRocket2Line, RiSearchLine, RiSparkling2Line, RiStarSmileLine } from 'react-icons/ri';
import { PARTY_PLACES as PLACES } from './ways';
import { PlayersChip, Stick, TouchButton } from '../../runtime/hud';
import WalkAs from './WalkAs';

// The party’s controls, kept out of the party’s way: where you are, on a
// small plate in the top corner, with the mass meter under it (./mass.js:
// everything set off fills it, and full, the party goes full mass); a rail
// of three buttons down the right (on a phone, a bar along the foot), each
// opening one small card beside it: the places to go (./ways.js's
// PARTY_PLACES, the mela down the street among them), the things to set
// off, and the rest (the world's menu, with every place and game in the
// world, the entry again, the gazebo, the interval, a walk to the Tiffin
// House, the film, the music, the way out). One card at a time; a click
// anywhere else, or Esc, puts it away. How to look round is said once, at
// the foot, and then goes. ./HeroEntry.jsx holds it, keeps where you are and
// says what each button does. On foot (./granbywalk.js), the plate names
// the room or the corner of the lawn you're in, the keys are said once
// instead, and a thumb gets the universe's stick and a jump.
//
// On foot, the plate also says who else is walking the party (online: the
// site's switch; ./useWalkOnline.js), or offers to show them; and the menu
// (More) starts with who you walk as: the next of your ship's two or
// yourself, and your look as yourself (./WalkAs.jsx).
//
// <PartyHud view onAct={(what, arg) => …} here onGo onAt meter music start walk walking calm quiet players /> —
// `onAct`: 'glitter', 'hype', 'interval', 'tiffin', 'games', 'watch', 'play', 'find',
// 'walk', 'calm' (the No flashing switch; `calm`, whether it's on), 'clip' (the next way to
// have the birthday clip, ./clipplay.js; `clipMode`, the one kept), 'menu',
// 'fired' (arg: what was set off, for the meter); the rest go straight to
// the scene. `here`: the place the camera's at (an id of PARTY_PLACES, or
// 'party'), `onGo(id)` to go to one, `onAt(name)` where your feet are, named
// as the walk names it; `meter`: a ref for the meter's bar, which the page
// fills. `walk`: whether going on foot is offered; `walking`: whether you are. `quiet`: the Tiffin House has you (the plate, the rail and the walking keys step aside, ./party.css; 'station', 'seat' or 'card' where it holds you still, and the stick and jump go too). `players`: useWalkOnline's { on,
// count, allies, join, available }, shown while walking.

const FIRE = [
  ['confetti', 'Confetti', RiStarSmileLine, '#ff4fa8'],
  ['glitter', 'Glitter', RiSparkling2Line, '#ffd23a'],
  ['boom', 'Boom', RiFireLine, '#ff7a2a'],
  ['poppers', 'Poppers', RiMagicLine, '#43d2ff'],
  ['flashmob', 'Flash mob', RiGroupLine, '#b07aff'],
  ['hype', 'Air horn', RiMegaphoneLine, '#8dff7a'],
  ['rockets', 'Rockets', RiRocket2Line, '#ff7ad0'],
];
const OWN = new Set(['glitter', 'hype']);
// (the birthday clip's ways, as the switch says them: ./clipplay.js CLIP_MODES)
const CLIP_WORDS = { first: 'first, then the entry', side: 'at the side', audio: 'just the sound', off: 'none' };

export default function PartyHud({ view, onAct, here = 'party', onGo, onAt, meter, music, start, walk = false, walking = false, calm = false, clipMode = 'side', quiet = false, players = null, padDock = false, onPadDock }) {
  // (who you walk as, for the menu's Walk as: ./WalkAs.jsx)
  const whoNow = useCallback(() => view.current?.party.who() ?? null, [view]);
  const [open, setOpen] = useState(null); // 'places' | 'fire' | 'more'
  const [afoot, setAfoot] = useState(null); // where you've walked to, by name
  const at = useRef(onAt);
  at.current = onAt;
  const hud = useRef(null);
  const card = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    if (padDock) hud.current?.querySelector('button')?.focus({ preventScroll: true });
    else setOpen(null);
  }, [padDock]);

  // (a click anywhere but the rail and its card puts the card away)
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (!hud.current?.contains(e.target)) setOpen(null);
    };
    document.addEventListener('pointerdown', away);
    card.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  // on foot: where you are, asked of the scene a few times a second
  useEffect(() => {
    if (!walking) return undefined;
    const ask = () => {
      const place = view.current?.party.where()?.place ?? null;
      setAfoot(place);
      if (place) at.current?.(place);
    };
    ask();
    const t = setInterval(ask, 300);
    return () => {
      clearInterval(t);
      setAfoot(null);
    };
  }, [walking, view]);

  const toggle = (which) => (e) => {
    opener.current = e.currentTarget;
    setOpen((o) => (o === which ? null : which));
  };
  const close = () => {
    setOpen(null);
    opener.current?.focus({ preventScroll: true });
  };
  const go = (id) => {
    onGo(id);
    setOpen(null);
    onPadDock?.(false);
  };
  const fire = (id) => {
    if (id !== 'hype') view.current?.party.fire(id);
    if (OWN.has(id)) onAct(id);
    onAct('fired', id);
  };
  const then = (fn) => () => {
    setOpen(null);
    onPadDock?.(false);
    fn();
  };
  const place = walking ? afoot : PLACES.find(([id]) => id === here)?.[1];

  const RAIL = [
    ['places', 'Places', RiMapPin2Line],
    ['fire', 'Set off', RiSparkling2Line],
    ['more', 'More', RiMoreFill],
  ];
  const TITLES = { places: 'Go to', fire: 'Set off', more: 'The party' };

  return (
    <div className="px-hud" data-walking={walking || undefined} data-quiet={quiet ? String(quiet) : undefined}>
      <p className="px-where">
        <span className="px-kicker">Granby Ct</span>
        <span className="px-where-name">
          Dickansh’s <span>16th</span>
        </span>
        {place && <span className="px-where-at">{place}</span>}
        <span className="px-mass" title="Everything you set off fills it: full, the party goes full mass">
          <span className="px-mass-word">Mass</span>
          <span className="px-mass-track" aria-hidden="true">
            <span ref={meter} className="px-mass-bar" />
          </span>
        </span>
        {walking && players && (
          <PlayersChip
            className="px-where-who"
            count={players.count}
            allies={players.allies}
            on={players.on}
            onJoin={players.join}
            onOpen={null}
            available={players.available}
            noun="guests"
            note={null}
            lore={{ off: 'Go online, and walk the party with everyone else who’s here', on: 'Everyone else walking the party' }}
          />
        )}
      </p>

      <div ref={hud} className="px-dock" data-pad-menu={padDock || undefined} onKeyDown={(e) => {
        if (e.key !== 'Escape' || !padDock) return;
        e.preventDefault();
        e.stopPropagation();
        if (open) close();
        else onPadDock?.(false);
      }}>
        <nav className="px-rail" aria-label="The party">
          {walk && (
            <button type="button" className="px-rail-btn" aria-pressed={walking} onClick={then(() => onAct('walk', here))}>
              {walking ? <RiEyeLine aria-hidden="true" /> : <RiFootprintLine aria-hidden="true" />}
              <span>{walking ? 'Look on' : 'On foot'}</span>
            </button>
          )}
          {RAIL.map(([id, label, Icon]) => (
            <button key={id} type="button" className="px-rail-btn" aria-expanded={open === id} aria-controls={open === id ? 'px-card' : undefined} onClick={toggle(id)}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {open && (
          <section
            ref={card}
            id="px-card"
            className="px-card"
            data-card={open}
            aria-label={TITLES[open]}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              e.stopPropagation();
              close();
            }}
          >
            <header className="px-card-top">
              <h2 className="px-card-title">{TITLES[open]}</h2>
              <button type="button" className="px-icon" aria-label="Put it away" onClick={close}>
                <RiCloseLine aria-hidden="true" />
              </button>
            </header>

            {open === 'places' && (
              <div className="px-places">
                {PLACES.map(([id, name, c]) => (
                  <button key={id} type="button" className="px-place" style={{ '--c': c }} aria-current={here === id ? 'true' : undefined} onClick={() => go(id)}>
                    <span className="px-dot" aria-hidden="true" />
                    {name}
                  </button>
                ))}
              </div>
            )}

            {open === 'fire' && (
              <div className="px-acts">
                {FIRE.map(([id, name, Icon, c]) => (
                  <button key={id} type="button" className="px-act" style={{ '--c': c }} onClick={() => fire(id)}>
                    <Icon aria-hidden="true" />
                    {name}
                  </button>
                ))}
              </div>
            )}

            {open === 'more' && (
              <ul className="px-more">
                {walking && (
                  <li className="px-more-who">
                    <WalkAs get={whoNow} swap={() => view.current?.party.swap()} rewear={() => view.current?.party.rewear()} />
                  </li>
                )}
                <li>
                  <button type="button" onClick={then(() => onAct('menu'))}>
                    <RiCompass3Line aria-hidden="true" /> Every place and game
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => start(false))}>
                    <RiRestartLine aria-hidden="true" /> Hero entry again
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => view.current?.party.through())}>
                    <RiDoorOpenLine aria-hidden="true" /> Through the gazebo, to the island
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => onAct('interval'))}>
                    <RiCupLine aria-hidden="true" /> Interval
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => onAct('tiffin'))}>
                    <RiRestaurantLine aria-hidden="true" /> The Tiffin Room: eat, or cook a day
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => onAct('games'))}>
                    <RiGamepadLine aria-hidden="true" /> The mela’s games
                  </button>
                </li>
                <li>
                  <button type="button" aria-pressed={calm} onClick={then(() => onAct('calm'))}>
                    <RiEyeOffLine aria-hidden="true" /> No flashing{calm ? ': on' : ''}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => onAct('clip'))}>
                    <RiFilmLine aria-hidden="true" /> The birthday clip: {CLIP_WORDS[clipMode]}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={then(() => onAct('watch'))}>
                    <RiMovie2Line aria-hidden="true" /> Watch the 16th
                  </button>
                </li>
                {!music && (
                  <li>
                    <button type="button" onClick={then(() => onAct('play'))}>
                      <RiPlayList2Line aria-hidden="true" /> Play the playlist
                    </button>
                  </li>
                )}
                <li>
                  <button type="button" onClick={then(() => onAct('find'))}>
                    <RiSearchLine aria-hidden="true" /> Find music
                  </button>
                </li>
                <li className="px-more-out">
                  <button type="button" onClick={then(() => view.current?.leave())}>
                    <RiArrowLeftLine aria-hidden="true" /> Back to the gateway
                  </button>
                </li>
              </ul>
            )}
          </section>
        )}
      </div>

      {walking ? (
        <p key="walk" className="px-hint">
          <span>
            <kbd className="hud-cap px-key">W</kbd>
            <kbd className="hud-cap px-key">S</kbd> walk
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">A</kbd>
            <kbd className="hud-cap px-key">D</kbd> step aside
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">←</kbd>
            <kbd className="hud-cap px-key">→</kbd> turn
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">Shift</kbd> run
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">Space</kbd> jump
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">V</kbd> your own eyes
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">Esc</kbd> stop
          </span>
        </p>
      ) : (
        <p key="look" className="px-hint">
          <span>Drag to look round</span>
          <span aria-hidden="true">·</span>
          <span>Scroll to come closer</span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="hud-cap px-key">Esc</kbd> to leave
          </span>
        </p>
      )}

      {walking && (
        <>
          <Stick className="px-stick" label="Walk" onMove={(x, y) => view.current?.party.stick(x, -y)} />
          <TouchButton size={64} className="px-jump" aria-label="Jump" onPress={() => view.current?.party.jump(true)} onRelease={() => view.current?.party.jump(false)}>
            <RiArrowUpDoubleLine aria-hidden="true" />
          </TouchButton>
        </>
      )}
    </div>
  );
}
