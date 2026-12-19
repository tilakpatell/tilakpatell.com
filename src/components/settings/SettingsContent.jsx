import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BUDGETS, LEVELS, quality, setQuality, setSharpness, sharpness } from '../../lib/device';
import { setMode3D } from '../../lib/gpu';
import { handheld } from '../../lib/handheld';
import { onSoundChange, onVoicesChange, setSound, setVoicesOn, setVolumes } from '../../lib/audio';
import { applyMotion, read, renderResolutionLabel, write } from './settings.js';
import { autoHint, drawnLine, resolutionHint } from './drawn.js';
import { useDrawn } from './useDrawn.js';
import DeviceReadout from './DeviceReadout';
import General from './General.jsx';
import { useTheme } from '../../theme/ThemeProvider';
import { labelOf, pictureShown } from './sections.js';
import { InSheet } from './sheet.js';
import Video from './Video.jsx';
import { useVideo } from './useVideo.js';
import { Row, Segmented, Slider } from './parts.jsx';
import { write as writeVideo } from '../../lib/video.js';
import '../../styles/lazy/settings.css';

const LABEL = { auto: 'Auto', low: 'Low', mid: 'Medium', high: 'High', ultra: 'Ultra' };

// Both the site's sheet and the world's pause menu draw these sections, in
// this order (sections.js): General, Graphics, the universe's picture, Sound,
// Controls, Data, About this device. The menu's own controls (`children`)
// come first there. In the sheet the picture is one section, folded under a
// disclosure on a page that draws no universe; in the menu its groups are
// columns of their own, as before.
export default function SettingsContent({ onNavigate, at, onFocused, className = '', children, inFlight = false }) {
  const body = useRef(null);
  const sheet = useContext(InSheet);
  const phone = handheld();
  const theme = useTheme();
  const { pathname } = useLocation();
  const [s, setS] = useState(() => ({ ...read(), sharpness: sharpness() }));
  const [q, setQ] = useState(quality);
  const [reload, setReload] = useState(null); // { level, world } when the world that's up can't retune
  const hintId = useId();
  const qualityHint = `${hintId}-quality`;

  // An ordinary menu visit keeps the menu's tab focus and saved scroll. A
  // request from the gear, palette or graphics note can focus a section.
  useEffect(() => {
    if (at === undefined) return undefined;
    const into = requestAnimationFrame(() => {
      const head = at && body.current?.querySelector(`#settings-${CSS.escape(at)}`);
      if (head) {
        head.scrollIntoView({ block: 'start', behavior: 'instant' }); // (opened there, not travelled to)
        head.focus({ preventScroll: true });
      } else {
        const dialog = body.current?.closest('[role="dialog"]');
        const first = dialog?.querySelector('[role="tab"][aria-selected="true"]') ?? dialog?.querySelector('button');
        first?.focus({ preventScroll: true });
      }
      onFocused?.();
    });
    return () => cancelAnimationFrame(into);
  }, [at, onFocused]);

  // Commands in the palette can change these while the menu stays open.
  useEffect(() => {
    const sound = onSoundChange((value) => setS((prev) => ({ ...prev, sound: value })));
    const voices = onVoicesChange((value) => setS((prev) => ({ ...prev, voicesOn: value })));
    const resolution = (event) => setS((prev) => ({ ...prev, sharpness: event.detail }));
    window.addEventListener('tp:sharpness', resolution);
    return () => {
      sound();
      voices();
      window.removeEventListener('tp:sharpness', resolution);
    };
  }, []);

  // the world that's up couldn't retune: offer to build it again
  useEffect(() => {
    const onReload = (e) => setReload(e.detail);
    window.addEventListener('tp:quality-reload', onReload);
    return () => window.removeEventListener('tp:quality-reload', onReload);
  }, []);

  // (a video control that is not live: the world is built once, as a quality
  // change on a world that cannot retune; the same reload offer)
  const needsReload = () => setReload({ level: q.level, world: null, video: true });

  const change = (patch) => {
    const next = write(patch);
    if ('sharpness' in patch) setSharpness(next.sharpness);
    setS({ ...next, sharpness: sharpness() });
    if ('quality' in patch) {
      setReload(null);
      setQuality(next.quality);
      setQ(quality());
      // (a preset is a whole row of the picture's controls: the overrides go, lane V1)
      writeVideo({ preset: next.quality === 'auto' ? null : next.quality });
    }
    if ('three' in patch) setMode3D(next.three);
    if ('sound' in patch) setSound(next.sound);
    if ('voicesOn' in patch) setVoicesOn(next.voicesOn);
    if ('volume' in patch || 'music' in patch || 'voices' in patch || 'effects' in patch) setVolumes({ master: next.volume, music: next.music, voices: next.voices, effects: next.effects });
    if ('motion' in patch) applyMotion(next.motion);
    if ('mode' in patch) theme?.setMode(next.mode);
  };

  const video = useVideo();
  const ceiling = BUDGETS[q.level]?.ratio ?? 2;
  // (what the world that is up draws now, and the level it was made at: where
  // Auto came to hold another under it, lib/device's holdMeasured, the same
  // reload is offered as for a level picked here)
  const drawn = useDrawn();
  const madeAt = !reload && LEVELS.includes(drawn?.built) && drawn.built !== q.level ? drawn.built : null;
  const qualityOptions = [['auto', `Auto · ${LABEL[q.auto]}`], ...LEVELS.map((l) => [l, LABEL[l]])];

  return (
    <div ref={body} className={`settings-body ${className}`.trim()}>
      {children}
      <General motion={s.motion} onChange={change} onNavigate={onNavigate} />

      <section aria-labelledby="settings-graphics">
        <h3 id="settings-graphics" tabIndex={-1}>{labelOf('graphics')}</h3>
        <Row
          title="Quality"
          badge={video.custom ? 'Custom' : null}
          id={qualityHint}
          hint={
            q.pinned
              ? `The address (?quality=${q.level}) pins ${LABEL[q.level]} for this visit; take it out of the address to choose here.`
              : q.mode === 'auto'
              ? autoHint(q)
              : `${LABEL[q.level]}, picked by you: never lowered on its own. Auto would pick ${LABEL[q.auto]}.`
          }
        >
          <Segmented label="Quality" value={q.mode} options={qualityOptions} onChange={(v) => change({ quality: v })} describedBy={qualityHint} disabled={q.pinned} />
          {reload && (
            <p className="settings-reload" role="status">
              This world builds its detail once.{' '}
              <button type="button" className="settings-link" onClick={() => {
                  setReload(null);
                  window.dispatchEvent(new Event('tp:world-reload'));
                }}>
                {reload.video ? 'Reload it with these settings' : `Reload it at ${LABEL[reload.level]}`}
              </button>
            </p>
          )}
          {madeAt && (
            <p className="settings-reload" role="status">
              This world was made at {LABEL[madeAt]}.{' '}
              <button type="button" className="settings-link" onClick={() => window.dispatchEvent(new Event('tp:world-reload'))}>
                Reload it at {LABEL[q.level]}
              </button>
            </p>
          )}
        </Row>
        <Row id={`${hintId}-three`} title="3D" hint={phone ? 'Auto keeps a phone’s pages flat, quick and light; On draws them in 3D. Off keeps every page flat.' : 'Auto draws in 3D wherever the browser can. Off keeps every page flat.'}>
          <Segmented label="3D" value={s.three} options={[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]} onChange={(v) => change({ three: v })} describedBy={`${hintId}-three`} />
        </Row>
        <Row id={`${hintId}-res`} title="Render resolution" hint={resolutionHint({ level: q.level, ceiling })}>
          <Slider label="Render resolution" value={s.sharpness} min={0.5} max={2} step={0.25} onChange={(v) => change({ sharpness: v })} show={renderResolutionLabel} describedBy={`${hintId}-res`} />
          {drawn && <p className="settings-reload">{drawnLine(drawn)}</p>}
        </Row>
      </section>

      {!sheet ? (
        <Video onNeedsReload={needsReload} />
      ) : pictureShown(pathname) === 'open' ? (
        <section aria-labelledby="settings-picture">
          <h3 id="settings-picture" tabIndex={-1}>{labelOf('picture')}</h3>
          <Video onNeedsReload={needsReload} nested />
        </section>
      ) : (
        <section className="settings-fold-section">
          <details className="settings-fold">
            <summary id="settings-picture">Advanced: the universe’s picture</summary>
            <p className="settings-note">How the universe map and the worlds are drawn, one control at a time. Quality, above, sets them all at once.</p>
            <Video onNeedsReload={needsReload} nested />
          </details>
        </section>
      )}

      <section aria-labelledby="settings-sound">
        <h3 id="settings-sound" tabIndex={-1}>Sound</h3>
        <Row title="Sound">
          <Segmented label="Sound" value={s.sound ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => change({ sound: v === 'on' })} />
        </Row>
        <Row title="Everything">
          <Slider label="Everything" value={s.volume} disabled={!s.sound} onChange={(v) => change({ volume: v })} />
        </Row>
        <Row id={`${hintId}-effects`} title="Effects" hint="Engines, guns and everything else that isn’t a voice or music.">
          <Slider label="Effects" value={s.effects} disabled={!s.sound} onChange={(v) => change({ effects: v })} describedBy={`${hintId}-effects`} />
        </Row>
        <Row title="Music">
          <Slider label="Music" value={s.music} disabled={!s.sound} onChange={(v) => change({ music: v })} />
        </Row>
        <Row id={`${hintId}-voices`} title="Voices" hint="Off, nobody speaks aloud: what they say still shows.">
          <Segmented label="Voices" value={s.voicesOn ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => change({ voicesOn: v === 'on' })} disabled={!s.sound} describedBy={`${hintId}-voices`} />
          <Slider label="Voices" value={s.voices} disabled={!s.sound || !s.voicesOn} onChange={(v) => change({ voices: v })} describedBy={`${hintId}-voices`} />
        </Row>
      </section>

      <section aria-labelledby="settings-controls">
        <h3 id="settings-controls" tabIndex={-1}>Controls</h3>
        {phone ? (
          <p className="settings-note">Flight and compound controls live on a bigger screen, with the universe.</p>
        ) : (
          <ul className="settings-links">
            {!inFlight && (
              <li>
                <Link to="/universe" onClick={onNavigate}>
                  Flight settings
                </Link>
                <span>
                  on the universe map
                  <span className="settings-key-hint">
                    , press <kbd className="kbd" data-size="sm">O</kbd>
                  </span>
                </span>
              </li>
            )}
            <li>
              <Link to="/avengers/compound" onClick={onNavigate}>
                The compound’s settings
              </Link>
              <span>
                in the Avengers compound
                <span className="settings-key-hint">
                  , press <kbd className="kbd" data-size="sm">O</kbd>
                </span>
              </span>
            </li>
          </ul>
        )}
      </section>

      <section aria-labelledby="settings-data">
        <h3 id="settings-data" tabIndex={-1}>Data</h3>
        {!phone && (
          <Row id={`${hintId}-download`} title="Ask before a big download" hint="On a tablet, with Data Saver on or on a weak device, a heavy world waits for you to say. It always asks when storage is short.">
            <Segmented label="Ask before a big download" value={s.askBigDownload ? 'ask' : 'load'} options={[['ask', 'Ask'], ['load', 'Just load']]} onChange={(v) => change({ askBigDownload: v === 'ask' })} describedBy={`${hintId}-download`} />
          </Row>
        )}
        <ul className="settings-links">
          <li>
            <Link to="/worlds" onClick={onNavigate}>
              Installed worlds
            </Link>
            <span>what this device keeps, and how big it is</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="settings-device">
        <h3 id="settings-device" tabIndex={-1}>
          About this device
        </h3>
        <DeviceReadout />
      </section>
    </div>
  );
}
