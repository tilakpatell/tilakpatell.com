// Shared HUD chrome, meters, prompts and card-fallback views for Middle-earth's
// 12 town chapters. Preserves every town's exact CSS classes, IDs, ARIA labels
// and keyboard cues.

import { TownMenu, Travellers } from './TownHud';

export function TownTopHud({ walking, titleId, title, hiddenTitle = title, objective, chapter, doneCount, totalCount, list, setList, touch, trav, mapRef = null, ring = null, extra }) {
  return (
    <>
      {walking && (
        <div className="shire-hud shire-hud-top">
          <div className="shire-brand">
            <h1 id={titleId} className="shire-title">
              {title}
            </h1>
            <p className="shire-objective" aria-live="polite">
              <span aria-hidden="true">✦</span> {objective}
            </p>
          </div>
          <div className="shire-side">
            <TownMenu chapter={chapter} />
            {mapRef && <canvas ref={mapRef} className="shire-map" width="150" height="150" aria-hidden="true" />}
            <button type="button" className="shire-chip" onClick={() => setList((v) => !v)} aria-expanded={list}>
              <b>{doneCount}</b> of {totalCount} done {!touch && <kbd className="hud-cap shire-key">M</kbd>}
            </button>
            {extra}
            {trav && <Travellers trav={trav} />}
            {ring && (
              <>
                <button type="button" className="shire-chip shire-ring-btn" data-on={ring.wearing || undefined} onClick={ring.onToggle}>
                  {ring.wearing ? 'Take it off' : 'The Ring'} {!touch && <kbd className="hud-cap shire-key">R</kbd>}
                </button>
                {ring.wearing && <TownMeter gauge="eye" label="The Eye" barClass="shire-meter-eye" ariaLabel="The Eye" max={1} />}
              </>
            )}
          </div>
        </div>
      )}
      {!walking && (
        <h1 id={titleId} className="sr-only">
          {hiddenTitle}
        </h1>
      )}
    </>
  );
}

export function TownToast({ toast, socialHint }) {
  return (
    <>
      {socialHint && !toast && <p className="shire-toast">{socialHint}</p>}
      {toast && (
        <p className="shire-toast" data-bad={toast.bad || undefined} role="status" key={toast.at}>
          {toast.text}
        </p>
      )}
    </>
  );
}

export function TownDoorPrompt({ here, walking, touch, onEnter, children }) {
  if (!here || !walking) return null;
  return (
    <div className="shire-door">
      <p className="shire-door-name">{here.name}</p>
      <button type="button" className="btn btn-primary" onClick={onEnter}>
        {!touch && <kbd className="hud-cap shire-key key-first">E</kbd>} {here.act}
      </button>
      {children}
    </div>
  );
}

export function TownMeter({ gauge, label, barClass = '', ariaLabel, max = 100 }) {
  return (
    <div className="shire-meter" role="meter" data-g={gauge} aria-label={ariaLabel} aria-valuemin={0} aria-valuemax={max}>
      <span className="shire-meter-label">{label}</span>
      <span className={barClass ? `shire-meter-bar ${barClass}` : 'shire-meter-bar'}>
        <span />
      </span>
    </div>
  );
}

export function TownCards({ titleId, title, lead, prog, three, gl, retry, side = null, sideDone = false, subject = null }) {
  const it = subject ? `here’s ${subject}` : 'here it is';
  const subj3d = subject ? `The 3D ${subject}` : 'The 3D';
  const msg =
    gl === 'lost'
      ? `The graphics chip reset, so ${it} as cards.`
      : gl === 'failed'
        ? `${subj3d} couldn’t start here, so here it is as cards.`
        : three.held
          ? `${subj3d} isn’t loaded yet, so here it is as cards.`
          : `3D is switched off, so ${it} as cards.`;

  return (
    <div className="shell shire-cards-wrap">
      <h1 id={titleId} className="title">
        {title}
      </h1>
      <p className="lead mt-4 max-w-[60ch]">
        {lead} {prog.objective}
      </p>
      {three.can && (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
          {msg}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (!three.on) three.set('auto');
              retry();
            }}
          >
            {three.on ? 'Try 3D again' : three.held ? 'Load the 3D' : 'Turn 3D on'}
          </button>
        </p>
      )}
      <ul className="shire-cards">
        {prog.quests.map((q) => (
          <li key={q.id} data-done={q.done || undefined}>
            <p className="shire-list-name">{q.name}</p>
            <p className="shire-list-sub">{q.where}</p>
            <p className="mt-2 text-sm text-muted">{q.blurb}</p>
            {q.done && <p className="mt-2 text-sm font-semibold">Done</p>}
          </li>
        ))}
        {side && (
          <li data-side>
            <p className="shire-list-side">On the side</p>
            <p className="shire-list-name">{side.name}</p>
            <p className="shire-list-sub">{side.where}</p>
            <p className="mt-2 text-sm text-muted">{side.blurb}</p>
            {sideDone && <p className="mt-2 text-sm font-semibold">Done</p>}
          </li>
        )}
      </ul>
    </div>
  );
}
