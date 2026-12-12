import { useLayoutEffect, useRef } from 'react';
import { Exit, GAP, Hud, Menu, MiniMap, Objective, Prompt, QuestList, Stick, Toast, TouchButton, ViewItem, Vitals, minimapSize } from '../../../runtime/hud';
import { useMediaQuery } from '../../../lib/hooks';
import { drawMap } from './map';

// The HUD over Cybertron's world, in the kit's frame (runtime/hud): the
// mission's plate with its pointer on the left of the top row, the Menu on
// the right and the map under it; his health, boost and energon at the foot
// with the prompt and whoever is speaking; on touch, the thumbs under them.
// Until Play, the start card has the screen: the plate and the Menu only.
// What changes with the game's words (the mission, its step, who is near)
// comes as `hud`, sim.hud()'s copy, set when sim.gauge().rev moves; what
// changes every frame is not React's: ./hudWrite.js finds the elements here
// that the numbers are written into, after each render, and writes them.
//
// A phone's look pad is the page's, under this (the frame lets touches
// through); its stick and buttons are here, in the frame's thumbs row.

export default function GameHud({ hud, socialHint, sim, playing, touch, first, toast, list, menu, more = null, yaw, others, onStick, press, hold, onLeave, onView, onList }) {
  const short = useMediaQuery('(max-height: 520px)');
  const narrow = useMediaQuery('(max-width: 639px)');
  // (the kit's sizes, and a smaller disc where the plate and the thumbs need the room)
  const mapSize = short || narrow ? 112 : minimapSize(1e4, touch);
  // Where what hangs in the middle (the toast) may start: under the plate,
  // which is taller than the Menu's row the frame measures, and under the
  // map too where the screen is too narrow to pass between them. Measured,
  // and again whenever either changes size
  const plate = useRef(null);
  useLayoutEffect(() => {
    const el = plate.current;
    const frame = el?.closest('.cyw-hud');
    if (!frame) return undefined;
    const fit = () => {
      const f = frame.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const m = frame.querySelector('.cyw-map .hud-minimap-disc')?.getBoundingClientRect();
      let under = b.bottom - f.top;
      if (m?.height && m.left - b.right < 20 * 16) under = Math.max(under, m.bottom - f.top);
      frame.style.setProperty('--cyw-under', `${Math.round(under + GAP)}px`);
    };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    ro?.observe(frame);
    return () => ro?.disconnect();
  }, [playing, mapSize]);

  const m = hud.mission;
  const offer = hud.offers[0];
  // (the key first, as every prompt; Q where the talk needs the robot)
  const near = hud.near;
  const prompt = near ? (near.type === 'talk' ? { k: 'E', verb: socialHint || 'Talk', thing: near.label } : near.type === 'shift' ? { k: 'Q', verb: 'Transform to talk', thing: near.label } : { k: 'E', verb: near.label }) : null;

  const brand = (
    <div className="cyw-plate" ref={plate}>
      <p className="cyw-plate-title">{m ? m.title : hud.area}</p>
      <Objective
        className="cyw-plate-text"
        text={
          m ? (
            <>
              {m.place && <span className="cyw-place">In {m.place} · </span>}
              {m.text}
              {/* (written by the frame: ./hudWrite.js) */}
              {m.count && <b className="cyw-count" />}
              {m.timer !== null && <b className="cyw-timer" />}
            </>
          ) : offer ? (
            <>
              {offer.giver} has something for you: <strong>{offer.title}</strong>
            </>
          ) : hud.target ? (
            'More to do through the bridge'
          ) : (
            'Nothing more to do here'
          )
        }
      />
      {hud.target && (
        <p className="cyw-pointer" data-foe={hud.target.foe || undefined}>
          <span className="cyw-arrow" aria-hidden="true" />
          <span className="cyw-where" />
        </p>
      )}
      {hud.boss && (
        <div className="cyw-boss">
          <p>
            {hud.boss.name}
            {hud.boss.form === 'tank' ? ' · tank' : ''}
          </p>
          <span className="hud-bar">
            <span />
          </span>
        </div>
      )}
    </div>
  );

  const tools = (
    <>
      {playing && touch && <Exit className="cyw-leave" onLeave={onLeave} touch />}
      <Menu className="cyw-menu" todo={{ label: 'Missions', done: hud.done, total: hud.total, onOpen: () => onList(true) }} players={menu.players} lore={menu.lore} way={menu.way}>
        <ViewItem view={first ? 'first' : 'third'} onToggle={onView} />
        {more /* (the menu every world has: the page's item for it, universe/shared/afoot) */}
      </Menu>
    </>
  );

  const foot = (
    <>
      <Vitals label="Health" className="cyw-vitals">
        {hud.mode === 'vehicle' && (
          <>
            <div className="hud-line">
              <span className="hud-label">Boost</span>
            </div>
            <span className="hud-bar cyw-boost">
              <span />
            </span>
          </>
        )}
        <div className="hud-line cyw-energon">
          <span className="hud-label">Energon</span>
          <b className="cyw-energon-n">{hud.energon}</b>
        </div>
      </Vitals>
      <div className="cyw-say">
        {hud.talk && (
          <div className="cyw-talk">
            <p className="cyw-talk-name">{hud.talk.name}</p>
            <p>{hud.talk.line}</p>
          </div>
        )}
        {playing && prompt && <Prompt className="cyw-prompt" k={prompt.k} verb={prompt.verb} thing={prompt.thing} touch={touch} />}
      </div>
      <span aria-hidden="true" />
    </>
  );

  const thumbs = playing && touch && (
    <>
      <Stick className="cyw-stick" onMove={onStick} label="Walk or drive" />
      <div className="cyw-buttons">
        <TouchButton className="cyw-fire" {...hold('touchFire')}>
          Fire
        </TouchButton>
        <TouchButton size={52} className="cyw-transform" {...press('touchShift')}>
          Transform
        </TouchButton>
        <TouchButton size={52} className="cyw-jump" {...press('touchJump')}>
          Jump
        </TouchButton>
        <TouchButton size={52} className="cyw-use" {...press('touchUse')}>
          Use
        </TouchButton>
        <TouchButton size={52} className="cyw-boost-btn" {...hold('touchRun')}>
          {hud.mode === 'vehicle' ? 'Boost' : 'Run'}
        </TouchButton>
      </div>
    </>
  );

  return (
    <Hud className="cyw-hud" brand={brand} tools={tools} foot={playing ? foot : null} thumbs={thumbs || null} touch={touch} data-side={hud.side} style={{ '--cyw-map': `${playing ? mapSize : 0}px` }}>
      {/* the map: the ground round him, the camera's way up; a tap opens the missions */}
      {playing && <MiniMap className="cyw-map" size={mapSize} draw={(ctx, size) => drawMap(ctx, size, sim, yaw(), others())} onOpen={() => onList(true)} label="Open the missions" />}
      {playing && hud.mode === 'robot' && !hud.down && <span className="cyw-cross" aria-hidden="true" />}
      <div className="cyw-hurt" aria-hidden="true" />
      <Toast
        className={toast?.long ? 'cyw-toast cyw-toast-long' : 'cyw-toast'}
        toast={
          toast && {
            key: toast.n,
            text: (
              <>
                <span className="cyw-toast-title">{toast.title}</span>
                <span>{toast.text}</span>
              </>
            ),
          }
        }
      />
      {list && <QuestList padMenu className="cyw-list" title="Missions" sub={`${hud.done} of ${hud.total} done · ${hud.energon} energon`} quests={sim.list()} next={sim.missions.active} onClose={() => onList(false)} />}
      {hud.down && <div className="cyw-down">Down</div>}
    </Hud>
  );
}
