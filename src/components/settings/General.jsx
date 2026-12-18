import { useEffect, useId, useState } from 'react';
import { handheld } from '../../lib/handheld';
import { openGuide } from '../../lib/palette';
import { restartSite } from '../../lib/restart';
import { VIEW_EVENT, readStart, saveStart } from '../../lib/view';
import { replayIntro } from '../../lib/visit';
import { useTheme } from '../../theme/ThemeProvider';
import { useAmbienceSetting } from '../ambience/setting';
import { ThemeOptions } from '../theme';
import { Row, Segmented } from './parts.jsx';
import { startRow } from './sections.js';

// General, the panel's first section: what a visitor of either view wants
// before any graphics. Which view the site opens in, how it looks, how much
// it moves, and the visit itself (the intro again, a tour, starting over).

// the kept pick, current while the panel is open (the nav's switch changes it too)
function useStart() {
  const [start, setStart] = useState(readStart);
  useEffect(() => {
    const onPick = (e) => setStart(e.detail ?? readStart());
    window.addEventListener(VIEW_EVENT, onPick);
    return () => window.removeEventListener(VIEW_EVENT, onPick);
  }, []);
  return start;
}

// (drawn only inside the shell: a surface with no ThemeProvider above it has
// no colours to set)
function Appearance({ onMode }) {
  const theme = useTheme();
  const [backgrounds, setBackgrounds] = useAmbienceSetting();
  const hintId = useId();
  if (!theme) return null;
  return (
    <>
      <Row id={`${hintId}-appearance`} title="Appearance" hint="System follows your device’s light or dark setting.">
        <Segmented label="Appearance" value={theme.modeChoice} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]} onChange={onMode} describedBy={`${hintId}-appearance`} />
      </Row>
      <Row id={`${hintId}-colours`} title="Site colours" hint="The companies I’ve worked at, your own colour and the ones you find along the way. Auto follows the page you’re on.">
        <div role="group" aria-label="Site colours" aria-describedby={`${hintId}-colours`}>
          <ThemeOptions compact backgrounds={false} />
        </div>
      </Row>
      <Row id={`${hintId}-backgrounds`} title="Backgrounds" hint="The moving backgrounds behind the classic site.">
        <Segmented label="Backgrounds" value={backgrounds ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onChange={(v) => setBackgrounds(v === 'on')} describedBy={`${hintId}-backgrounds`} />
      </Row>
    </>
  );
}

export default function General({ motion, onChange, onNavigate }) {
  const phone = handheld();
  const start = startRow({ start: useStart(), phone });
  const hintId = useId();
  const leave = (then) => () => {
    onNavigate?.();
    then();
  };
  return (
    <section aria-labelledby="settings-general">
      <h3 id="settings-general" tabIndex={-1}>General</h3>
      <Row id={`${hintId}-start`} title="Open the site in" hint={start.hint}>
        {start.shown && <Segmented label="Open the site in" value={start.value} options={start.options} onChange={saveStart} describedBy={`${hintId}-start`} />}
      </Row>
      <Appearance onMode={(v) => onChange({ mode: v })} />
      <Row id={`${hintId}-motion`} title="Motion" hint="Auto follows your system’s setting. Reduced calms the page’s animations.">
        <Segmented label="Motion" value={motion === 'reduced' ? 'reduced' : 'auto'} options={[['auto', 'Auto'], ['reduced', 'Reduced']]} onChange={(v) => onChange({ motion: v })} describedBy={`${hintId}-motion`} />
      </Row>
      <Row id={`${hintId}-visit`} title="This visit" hint="Start over forgets the visit (the intro, the view you picked, your ship and the tour) and keeps what you’ve unlocked, your colours and these settings.">
        <div className="settings-actions" role="group" aria-label="This visit" aria-describedby={`${hintId}-visit`}>
          {/* (a phone has no intro to play: the universe is for bigger screens) */}
          {!phone && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={leave(replayIntro)}>
              Replay the intro
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={leave(() => openGuide({ tab: 'site' }))}>
            Take a tour
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-describedby={`${hintId}-visit`} onClick={restartSite}>
            Start over
          </button>
        </div>
      </Row>
    </section>
  );
}
