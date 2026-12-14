// Sat at Bilbo's desk in Bag End (./bagend/): the Red Book's page (its
// number, date, title and few sentences of the tale), the last line said (a
// toy, a thing in the study, the night through the window, the Eye in the
// stone), and the desk's own things to do: turn the page, take up the Ring
// (and put it on, or cast it in the fire), look into the Palantír, look
// round the study, look out of the window, stand up. The words are the
// book's own (../redbook/pages.js); the 3D is the scene's, and the desk is
// the Red Book's study as Bag End holds it (../redbook/module.js's world).
//
//   <Reading reading={{ page, say, ring, stone, view }} touch desk onStand />
//   its keys: ./deskKeys.js

import { BACK, PAGES } from '../redbook/pages';

export default function Reading({ reading, touch, desk, onStand }) {
  const { page, say, ring = {}, stone = false, view = 'book' } = reading;
  const index = page?.index ?? 0;
  const p = PAGES[index] ?? null;
  const back = p ? null : BACK[index - PAGES.length];
  const last = PAGES.length + BACK.length - 1;
  const key = (k) => !touch && <kbd className="hud-cap shire-key key-first">{k}</kbd>;
  const help = touch ? 'Touch what stands up on the page, or anything in the study.' : 'Click what stands up on the page, or anything in the study. Drag to look round.';
  return (
    <div className="shire-panel shire-panel-read" role="region" aria-label="The Red Book, at Bilbo’s desk">
      <p className="shire-panel-help">{p ? `${index + 1} of ${PAGES.length} · ${p.date}` : 'The back of the book'}</p>
      <p className="shire-panel-title">{view === 'window' ? 'The night over the Hill' : stone ? 'The Palantír' : (p?.title ?? back?.title ?? 'The Red Book')}</p>
      {view === 'book' && !stone && p?.tale && <p className="shire-panel-say">{p.tale}</p>}
      <p className="shire-panel-help" aria-live="polite">
        {say ?? (view === 'window' ? 'Gandalf at the gate, and the Valar in the stars over him. Point at them.' : help)}
      </p>
      <div className="shire-panel-row">
        <button type="button" className="btn btn-ghost btn-sm" disabled={index <= 0} onClick={() => desk?.turn(-1)}>
          {key('←')} Back
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={index >= last} onClick={() => desk?.turn(1)}>
          {key('→')} Turn the page
        </button>
      </div>
      <div className="shire-panel-row">
        {ring.held ? (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => desk?.wearRing(true)}>
              {key('R')} Put it on
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => desk?.ringToFire()}>
              {key('F')} Into the fire
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" disabled={ring.cooling} aria-pressed={Boolean(ring.worn)} onClick={() => (ring.worn ? desk?.wearRing(false) : desk?.holdRing(true))}>
            {key('R')} {ring.worn ? 'Take the Ring off' : 'The Ring'}
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" aria-pressed={stone} onClick={() => desk?.holdStone()}>
          {key('P')} {stone ? 'Put the stone down' : 'The Palantír'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" aria-pressed={view === 'look'} onClick={() => desk?.setView(view === 'look' ? 'book' : 'look')}>
          {key('L')} Look round
        </button>
        <button type="button" className="btn btn-ghost btn-sm" aria-pressed={view === 'window'} onClick={() => desk?.setView(view === 'window' ? 'book' : 'window')}>
          {key('W')} The window
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onStand}>
          {key('Esc')} Stand up
        </button>
      </div>
    </div>
  );
}
