import { PAD_CAPS } from '../../../lib/padInUse';

// The same choices on a pad, keyboard or touch screen. The ship is still
// under the pilot’s control and flying away dismisses the offer.
export default function CapitalPrompt({ name, choose, pad = false }) {
  return (
    <div className="universe-prompt capital-prompt" role="group" aria-label={`Landing on ${name}`} data-on="">
      <strong aria-live="polite">{name}</strong>
      <button type="button" className="chip" aria-keyshortcuts="E" onClick={() => choose('hover')}>
        <kbd className="hud-cap map-key universe-prompt-key" aria-hidden="true">{pad ? PAD_CAPS.act : 'E'}</kbd>
        Launch fighter
      </button>
      <button type="button" className="chip" aria-keyshortcuts="Enter" onClick={() => choose('setdown')}>
        <kbd className="hud-cap map-key universe-prompt-key" aria-hidden="true">{pad ? `${PAD_CAPS.brake} + ${PAD_CAPS.act}` : 'Enter'}</kbd>
        Land destroyer
      </button>
    </div>
  );
}
