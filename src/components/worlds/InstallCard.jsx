import { useState } from 'react';
import { RiCloseLine, RiDownloadCloud2Line, RiCheckLine } from 'react-icons/ri';
import { CloseButton } from '../ui';
import { bytesHere, leftText, sizeText, timeText } from './usePack';

// The bar of an install in progress, in bytes, with the time left.
export function InstallBar({ progress, pack, label }) {
  const total = progress?.total ?? (pack ? bytesHere(pack) : 0);
  const done = progress?.done ?? 0;
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="install-bar-wrap">
      <div className="install-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        {/* (moved by a transform, which the browser animates without laying the card out again) */}
        <span style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <p className="install-bar-text">
        {sizeText(done)} of {sizeText(total)}
        {progress?.eta != null ? ` · ${leftText(progress.eta)}` : ''}
      </p>
    </div>
  );
}

// What a held world asks, the same in its corner card and in its loading
// veil (GateBody): one primary (Install, or Open once it is on this device;
// Load the 3D where the build made no pack), one ghost (Open once), and
// "Always load on this device" as a tick under them, kept for the press
// that lets the 3D in. `veil`: said inside a world's own loading card, a
// world with no light version, so nothing is said of one.
export function GateBody({ name, why, state = 'none', pack = null, mb = 0, progress = null, error = null, onInstall, onOpen, veil = false }) {
  const [always, setAlways] = useState(false);
  const bytes = pack ? bytesHere(pack) : 0;
  const size = pack ? sizeText(bytes) : `${mb} MB`;
  const open = () => onOpen(always);
  return (
    <>
      {state === 'open' ? (
        <p className="world-gate-text">It opens from here, no download. {why}</p>
      ) : pack ? (
        <p className="world-gate-text">
          Install it once ({size} of models, textures and sound, {timeText(bytes)} on a fair connection) and it opens from this device after. {why}
          {veil ? '' : ' You’re seeing the light version until it’s installed.'}
        </p>
      ) : (
        <p className="world-gate-text">
          About {size} of models and textures. {why}
          {veil ? '' : ' You’re seeing the light version until it loads.'}
        </p>
      )}
      {state === 'installing' && <InstallBar progress={progress} pack={pack} label={`Installing ${name}`} />}
      {state === 'failed' && (
        <p className="world-gate-text world-gate-error" role="alert">
          {error} What’s here is kept: Try again picks up where it stopped.
        </p>
      )}
      <div className="world-gate-actions">
        {state === 'open' ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={open}>
            Open
          </button>
        ) : state === 'none' ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={open}>
            Load the 3D · {size}
          </button>
        ) : state === 'installing' ? null : (
          <button type="button" className="btn btn-primary btn-sm" onClick={onInstall}>
            {state === 'failed' ? 'Try again' : `Install · ${size}`}
          </button>
        )}
        {state !== 'open' && state !== 'none' && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={open}>
            Open once
          </button>
        )}
      </div>
      {state !== 'open' && (
        <label className="world-gate-always">
          <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} /> Always load on this device
        </label>
      )}
    </>
  );
}

// A world's front door when it holds its 3D (WorldGate): a notice in the
// corner beside the guide's "?", over the world's light version. Its ×
// alone keeps the light version; the rest is GateBody.
export function InstallCard({ name, state = 'none', onLight, ...ask }) {
  return (
    <aside className="world-gate dialog dark-scope" role="dialog" aria-modal="false" aria-labelledby="world-gate-title">
      <CloseButton label="Keep it light" className="world-gate-x" onClick={onLight} />
      <p id="world-gate-title" className="dialog-title world-gate-title">
        {state === 'open' ? <RiCheckLine aria-hidden="true" /> : <RiDownloadCloud2Line aria-hidden="true" />} {state === 'open' ? `${name} is on this device` : `${name} is built in 3D`}
      </p>
      <GateBody name={name} state={state} {...ask} />
    </aside>
  );
}

// On a device that doesn't hold the world (a desktop), the offer to
// install a heavy one for next time: a pill, out of the way.
export function InstallPill({ state, pack, progress, onInstall, onClose }) {
  if (state === 'installing') {
    const total = progress?.total ?? bytesHere(pack);
    const pct = total ? Math.round(((progress?.done ?? 0) / total) * 100) : 0;
    return (
      <div className="world-gate-pill world-gate-pill-busy" role="progressbar" aria-label="Installing this world" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <RiDownloadCloud2Line aria-hidden="true" /> Installing · {pct}%
      </div>
    );
  }
  return (
    <div className="world-gate-pill-row">
      <button type="button" className="world-gate-pill" onClick={onInstall} title="Install it, and it opens from this device next time">
        <RiDownloadCloud2Line aria-hidden="true" /> {state === 'failed' ? 'Install stopped · Try again' : `Install · ${sizeText(bytesHere(pack))}`}
      </button>
      <button type="button" className="world-gate-pill-x" aria-label="Not now" onClick={onClose}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </div>
  );
}
