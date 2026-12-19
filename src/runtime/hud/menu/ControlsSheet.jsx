// Controls Remapping & Fight Accessibility sheet built on the judged menu kit
// (src/runtime/hud/menu/): one view of every action in src/lib/input/actions.js
// across Flight, Gunner, Helm, Battery, Sortie, Duel and On foot, with live
// keyboard and controller remapping, clash warnings + one-click swap, Xbox /
// DualSense / Generic SVG caps, tablet touch map, controller stick shaping
// (tp-pad), and all combat UI §10 feel & accessibility controls (tp-feel).
//
// Zero world imports; zero nested dialogs; zero backdrop-filter; SSR-safe.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FIGHTS, actionOf, actionsOf, isKeyCode } from '../../../lib/input/actions.js';
import { padFamily } from '../../../lib/input/caps.js';
import { legends } from '../../../lib/input/legend.js';
import { bindingsOf, conflictsFor, rebind, reset, swapBinding } from '../../../lib/input/remap.js';
import { PAD_DEFAULTS } from '../../../lib/input/padShape.js';
import { loadHands, loadPadSettings, onHandsChange, onPadSettingsChange, saveHands, savePadSettings } from '../../../lib/input/store.js';
import { loadAccessibilitySettings, loadFeelSettings, onFeelSettingsChange, resetFeelSettings, saveFeelSettings } from '../../../lib/feel/settings.js';
import { onPadInUse, padInUse } from '../../../lib/padInUse.js';
import { prefersReducedMotion } from '../../../lib/hooks.js';
import AccessibilitySection from './AccessibilitySection.jsx';
import Cap from './Cap.jsx';
import ControllerSection from './ControllerSection.jsx';
import { Rule } from './Edge.jsx';
import Legend from './Legend.jsx';
import Rail from './Rail.jsx';
import Tabs from './Tabs.jsx';
import { Act } from './fields.jsx';
import { capOf as menuCapOf } from './cap.js';
import { legendFor } from './legend.js';
import { sheetLook } from './look.js';
import {
  CONTROLS_SECTIONS,
  FAMILY_LABELS,
  FIGHT_LABELS,
  FIGHT_NOTES,
  HAND_LABELS,
  bindingCapsOf,
  clashMapOf,
  countCustomBindings,
  defaultFightFor,
  firstNewPadInput,
  inputDisplayName,
  mouseLabelOf,
  padCapOf,
  snapshotPadInputs,
  totalClashesOf,
  touchLabelOf,
} from './controls.js';
import './menu.css';
import './controlsSheet.css';

const HANDS = Object.freeze(['keys', 'pad', 'touch']);
const FAMILIES = Object.freeze(['xbox', 'playstation', 'generic']);
const FIGHT_NAMES = FIGHTS.map((f) => FIGHT_LABELS[f]);

const safeStorage = (override) => {
  if (override !== undefined) return override;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

const padFromBrowser = () => {
  try {
    const pads = globalThis.navigator?.getGamepads?.() ?? [];
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') return p;
    for (const p of pads) if (p && p.connected) return p;
  } catch {
    return null;
  }
  return null;
};

export default function ControlsSheet({
  skin = null,
  defaultFight = 'flight',
  initialSection = 'Controls',
  initialHand = null,
  initialFamily = null,
  storage: storageProp,
  reducedMotion: reducedProp,
  onChange = null,
  onClose = null,
  compact = true,
}) {
  const storage = safeStorage(storageProp);
  const livePad = useSyncExternalStore(onPadInUse, padInUse, () => false);
  const [section, setSection] = useState(() => (CONTROLS_SECTIONS.includes(initialSection) ? initialSection : 'Controls'));
  const [fight, setFight] = useState(() => defaultFightFor(defaultFight));
  const [hand, setHand] = useState(() => (HANDS.includes(initialHand) ? initialHand : livePad ? 'pad' : 'keys'));
  const [family, setFamily] = useState(() => (FAMILIES.includes(initialFamily) ? initialFamily : (padFromBrowser() ? padFamily(padFromBrowser().id) : 'xbox')));
  const [changes, setChanges] = useState(() => loadHands(storage));
  const [padSettings, setPadSettings] = useState(() => loadPadSettings(storage));
  const [feel, setFeel] = useState(() => loadFeelSettings(storage));
  const [access, setAccess] = useState(() => loadAccessibilitySettings(storage));
  const [rebinding, setRebinding] = useState(null);
  const [notice, setNotice] = useState('');
  const [focusKey, setFocusKey] = useState(null);
  const [touchUi, setTouchUi] = useState(false);
  const [reduced, setReduced] = useState(() => (reducedProp !== undefined ? Boolean(reducedProp) : false));
  const captureRef = useRef(null);

  useEffect(() => {
    if (reducedProp !== undefined) return void setReduced(Boolean(reducedProp));
    setReduced(prefersReducedMotion());
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, [reducedProp]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setTouchUi(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const offHands = onHandsChange(setChanges);
    const offPad = onPadSettingsChange(setPadSettings);
    const offFeel = onFeelSettingsChange(({ feel: f, accessibility: a }) => {
      setFeel(f);
      setAccess(a);
    });
    return () => {
      offHands();
      offPad();
      offFeel();
    };
  }, []);

  useEffect(() => {
    setFight(defaultFightFor(defaultFight));
  }, [defaultFight]);

  const look = useMemo(
    () => sheetLook({ skin, hand: livePad ? 'pad' : touchUi ? 'touch' : 'keys', kept: access.scale === 1 ? null : access.scale }),
    [skin, livePad, touchUi, access.scale],
  );
  const { edge, cut } = look;
  const bindings = useMemo(() => bindingsOf(fight, changes), [fight, changes]);
  const actions = useMemo(() => actionsOf(fight), [fight]);
  const clashes = useMemo(() => clashMapOf(bindings, fight, hand === 'touch' ? null : hand), [bindings, fight, hand]);
  const totalClashes = useMemo(() => totalClashesOf(bindings, fight), [bindings, fight]);
  const customCount = useMemo(() => countCustomBindings(changes, fight), [changes, fight]);

  const commitHands = useCallback((next, msg = '') => {
    setChanges(next);
    saveHands(storage, next);
    if (msg) setNotice(msg);
    onChange?.({ kind: 'hands', changes: next });
  }, [storage, onChange]);

  const commitPad = useCallback((patch, msg = '') => {
    const next = { ...padSettings, ...patch };
    setPadSettings(next);
    savePadSettings(storage, next);
    if (msg) setNotice(msg);
    onChange?.({ kind: 'pad', pad: next });
  }, [padSettings, storage, onChange]);

  const commitFeel = useCallback((patch, msg = '') => {
    const out = saveFeelSettings(storage, patch);
    setFeel(out.feel);
    setAccess(out.accessibility);
    if (msg) setNotice(msg);
    onChange?.({ kind: 'feel', feel: out.feel, accessibility: out.accessibility });
  }, [storage, onChange]);

  const applyInput = useCallback((target, input) => {
    const action = actionOf(target.fight, target.id);
    if (!action) return;
    const next = rebind(changes, target.fight, target.id, target.hand, [input]);
    const hits = conflictsFor(bindingsOf(target.fight, next), target.fight, target.id, target.hand);
    const label = inputDisplayName(input, target.hand, { family });
    const otherNames = hits.flatMap((h) => h.actions.map((oid) => actionOf(target.fight, oid)?.name ?? oid)).join(', ');
    commitHands(next, hits.length > 0 ? `${action.name} bound to ${label} · clashes with ${otherNames}` : `${action.name} bound to ${label}`);
    setRebinding(null);
  }, [changes, family, commitHands]);

  useEffect(() => {
    if (rebinding) captureRef.current?.focus({ preventScroll: true });
  }, [rebinding]);

  useEffect(() => {
    if (!rebinding) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setRebinding(null);
        setNotice('Rebind cancelled');
        return;
      }
      if (rebinding.hand !== 'keys') return;
      e.preventDefault();
      e.stopPropagation();
      if (!isKeyCode(e.code)) return void setNotice('That key cannot be bound');
      legends.learn(e);
      applyInput(rebinding, e.code);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebinding, applyInput]);

  useEffect(() => {
    if (!rebinding || rebinding.hand !== 'pad' || typeof requestAnimationFrame !== 'function') return undefined;
    let cancelled = false;
    let baseline = null;
    let frame = 0;
    const step = () => {
      if (cancelled) return;
      const pad = padFromBrowser();
      if (pad) {
        if (!baseline) baseline = snapshotPadInputs(pad);
        else {
          const fresh = firstNewPadInput(pad, baseline);
          if (fresh) {
            setFamily(padFamily(pad.id));
            applyInput(rebinding, fresh);
            return;
          }
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    };
  }, [rebinding, applyInput]);

  const handleSwap = (action, entry) => {
    const fallback = (actionOf(fight, action.id)?.[entry.hand] ?? []).filter((v) => v !== entry.input);
    const result = swapBinding(changes, fight, action.id, entry.hand, entry.input, fallback);
    if (result.swapped.length > 0) {
      const names = result.swapped.map((oid) => actionOf(fight, oid)?.name ?? oid).join(', ');
      commitHands(result.changes, `Swapped ${action.name} with ${names}`);
    } else {
      setNotice('That binding is fixed and cannot be swapped');
    }
  };

  const resetCurrentFight = () => {
    commitHands(reset(changes, fight), `${FIGHT_LABELS[fight]} controls reset to defaults`);
    setRebinding(null);
  };
  const resetPad = () => {
    setPadSettings({ ...PAD_DEFAULTS });
    savePadSettings(storage, PAD_DEFAULTS);
    setNotice('Controller settings reset to defaults');
    onChange?.({ kind: 'pad', pad: { ...PAD_DEFAULTS } });
  };
  const resetFeel = () => {
    const out = resetFeelSettings(storage);
    setFeel(out.feel);
    setAccess(out.accessibility);
    setNotice('Feel and accessibility reset to defaults');
    onChange?.({ kind: 'feel', feel: out.feel, accessibility: out.accessibility });
  };

  const legend = legendFor({
    acts: [
      { verb: 'confirm', words: 'Change', cap: hand === 'pad' ? padCapOf('a', family) : menuCapOf('Enter', 'keys') },
      { verb: 'back', words: rebinding ? 'Cancel' : 'Back', cap: hand === 'pad' ? padCapOf('b', family) : menuCapOf('Esc', 'keys') },
      { verb: 'reset', words: 'Reset', cap: hand === 'pad' ? padCapOf('y', family) : menuCapOf('R', 'keys') },
    ],
    hand: touchUi ? 'touch' : livePad ? 'letters' : 'keys',
    live: false,
  });

  const renderBindingChips = (action, b) => {
    if (hand === 'touch') {
      const tLabel = touchLabelOf(action.touch);
      return <span className="hm-bind-actions"><span className={tLabel ? 'hm-note' : 'hm-bind-unbound'}>{tLabel ?? 'No touch button'}</span></span>;
    }
    const chips = bindingCapsOf(action, b, { hand, family });
    const mouseNote = hand === 'keys' ? mouseLabelOf(action.mouse) : null;
    const isRebinding = rebinding && rebinding.fight === fight && rebinding.id === action.id && rebinding.hand === hand;
    const primaryClash = (clashes[action.id] ?? [])[0] ?? null;
    return (
      <span className="hm-bind-actions">
        {mouseNote && <span className="hm-note">{mouseNote}</span>}
        <button
          type="button"
          className="hm-bind-btn"
          disabled={!action.change}
          data-active={isRebinding || undefined}
          aria-label={action.change ? `Remap ${action.name} on ${HAND_LABELS[hand]}` : `${action.name} is fixed`}
          onClick={() => {
            if (!action.change) return;
            setNotice('');
            setRebinding({ fight, id: action.id, hand, previous: [...(b[hand] ?? [])] });
          }}
        >
          {isRebinding ? <span>Press…</span> : chips.length === 0 ? <span className="hm-bind-unbound">Unbound</span> : chips.map((entry) => (
            <span key={entry.code} className="hm-bind-actions">
              {entry.chord && <><Cap cap={entry.chord} cut={cut} /><span className="hm-bind-plus">+</span></>}
              <Cap cap={entry.cap} cut={cut} outline={!action.change} />
            </span>
          ))}
        </button>
        {action.toggle && (
          <button type="button" className="hm-bind-btn" aria-pressed={Boolean(b.toggle)} aria-label={`${action.name}: ${b.toggle ? 'Toggle' : 'Hold'}`} onClick={() => commitHands(rebind(changes, fight, action.id, 'toggle', !b.toggle), `${action.name} set to ${!b.toggle ? 'toggle' : 'hold'}`)}>
            {b.toggle ? 'Toggle' : 'Hold'}
          </button>
        )}
        {primaryClash && action.change && (
          <button type="button" className="hm-bind-btn" data-warn="" onClick={() => handleSwap(action, primaryClash)}>Swap</button>
        )}
      </span>
    );
  };

  const renderControls = () => (
    <div className="hm-controls-panel">
      <div className="hm-controls-bar">
        <div className="hm-controls-hands" role="group" aria-label="Input hand">
          {HANDS.map((h) => (
            <button key={h} type="button" className="hm-controls-pill" aria-pressed={hand === h} onClick={() => { setHand(h); setRebinding(null); }}>{HAND_LABELS[h]}</button>
          ))}
        </div>
        {hand === 'pad' && (
          <div className="hm-controls-hands" role="group" aria-label="Controller glyphs">
            {FAMILIES.map((fam) => (
              <button key={fam} type="button" className="hm-controls-pill" aria-pressed={family === fam} onClick={() => setFamily(fam)}>{FAMILY_LABELS[fam]}</button>
            ))}
          </div>
        )}
      </div>
      <Tabs
        tabs={FIGHT_NAMES}
        open={FIGHT_LABELS[fight]}
        onOpen={(label) => {
          const id = FIGHTS.find((f) => FIGHT_LABELS[f] === label);
          if (id) { setFight(id); setRebinding(null); setNotice(''); }
        }}
        last={touchUi ? null : hand === 'pad' ? padCapOf('lb', family) : menuCapOf('Q', 'keys')}
        next={touchUi ? null : hand === 'pad' ? padCapOf('rb', family) : menuCapOf('T', 'keys')}
        cut={cut}
        edge={edge}
        width={680}
      />
      <div className="hm-controls-status">
        <span>{FIGHT_NOTES[fight]}</span>
        {totalClashes > 0 && <span className="hm-controls-badge-warn" role="status">{totalClashes} {totalClashes === 1 ? 'clash' : 'clashes'}</span>}
        {customCount > 0 && <span className="hm-controls-badge-ok">{customCount} custom</span>}
      </div>
      {rebinding && (
        <div ref={captureRef} className="hm-capture" data-rebinding="" tabIndex={-1} role="status" aria-live="polite">
          <div className="hm-capture-copy">
            <strong>{actionOf(rebinding.fight, rebinding.id)?.name ?? rebinding.id}</strong>
            <span className="hm-note">{rebinding.hand === 'pad' ? 'Press any button or move a stick · Esc to cancel' : 'Press any key · Esc to cancel'}</span>
          </div>
          <div className="hm-capture-btns">
            <button type="button" className="hm-bind-btn" onClick={() => { commitHands(rebind(changes, rebinding.fight, rebinding.id, rebinding.hand, []), `${actionOf(rebinding.fight, rebinding.id)?.name ?? rebinding.id} unbound`); setRebinding(null); }}>Clear</button>
            <button type="button" className="hm-bind-btn" data-pad-back="" onClick={() => { setRebinding(null); setNotice('Rebind cancelled'); }}>Cancel</button>
          </div>
        </div>
      )}
      {notice && !rebinding && <p className="hm-controls-notice" role="status" aria-live="polite">{notice}</p>}
      <div className="hm-list hm-controls-group" role="group" aria-label={`${FIGHT_LABELS[fight]} bindings`}>
        {actions.map((action) => {
          const b = bindings[action.id] ?? { keys: action.keys, pad: action.pad, toggle: false };
          const clashNames = [...new Set((clashes[action.id] ?? []).flatMap((c) => c.others.map((oid) => actionOf(fight, oid)?.name ?? oid)))];
          const noteParts = [];
          if (clashNames.length > 0) noteParts.push(`Clashes with ${clashNames.join(', ')}`);
          else if (!action.change) noteParts.push('Fixed');
          else if (action.held?.[hand]) noteParts.push(`Hold ${action.held[hand]} s`);
          else if (action.when === 'down') noteParts.push('When down');
          else if (hand !== 'touch' && action.unread.includes(hand)) noteParts.push('Preset · not wired yet');
          return (
            <div key={action.id} className="hm-row hm-bind-row" data-clash={clashNames.length > 0 || undefined} data-focus={focusKey === action.id || undefined} onPointerEnter={() => setFocusKey(action.id)}>
              <div className="hm-bind-meta">
                <span className="hm-name">{action.name}</span>
                {noteParts.length > 0 && <span className="hm-note">{noteParts.join(' · ')}</span>}
              </div>
              {renderBindingChips(action, b)}
            </div>
          );
        })}
      </div>
      <div className="hm-controls-group">
        <Act name={`Reset ${FIGHT_LABELS[fight].toLowerCase()} to defaults`} note="Restores every key, button and toggle in this list." cap={touchUi ? null : hand === 'pad' ? padCapOf('y', family) : menuCapOf('Enter', 'keys')} cut={cut} edge={edge} tabIndex={0} focus={focusKey === 'reset-fight'} onFocus={() => setFocusKey('reset-fight')} onConfirm={resetCurrentFight} />
        <Act name="Reset all combat controls" note="Restores defaults for every fight and on-foot action." warn cap={touchUi ? null : hand === 'pad' ? padCapOf('y', family) : menuCapOf('Enter', 'keys')} cut={cut} edge={edge} tabIndex={0} focus={focusKey === 'reset-all'} onFocus={() => setFocusKey('reset-all')} onConfirm={() => { commitHands({}, 'All combat controls reset to defaults'); setRebinding(null); }} />
      </div>
    </div>
  );

  return (
    <section className="hm-root hm-controls" style={look.vars} data-compact={compact || undefined} aria-labelledby="hm-controls-heading">
      <div className="hm-controls-head">
        <div className="hm-controls-title-row">
          <h2 id="hm-controls-heading" className="hm-title">Controls and accessibility</h2>
          <span className="hm-note">Saved automatically to this browser</span>
        </div>
        <Rule edge={edge} width={960} />
      </div>
      <div className="hm-controls-split">
        <Rail sections={CONTROLS_SECTIONS} open={section} edge={edge} onOpen={(next) => { setSection(next); setRebinding(null); setNotice(''); }} />
        {section === 'Controls' ? renderControls() : section === 'Controller' ? (
          <ControllerSection padSettings={padSettings} family={family} onFamily={setFamily} edge={edge} cut={cut} touchUi={touchUi} focusKey={focusKey} onFocus={setFocusKey} onCommit={commitPad} onReset={resetPad} notice={notice} />
        ) : (
          <AccessibilitySection feel={feel} access={access} changes={changes} skin={skin} reduced={reduced} edge={edge} cut={cut} touchUi={touchUi} focusKey={focusKey} onFocus={setFocusKey} onCommitFeel={commitFeel} onCommitHands={commitHands} onResetFeel={resetFeel} notice={notice} />
        )}
      </div>
      <Legend legend={legend} cut={cut} onAct={(verb) => {
        if (verb === 'back') { if (rebinding) { setRebinding(null); setNotice('Rebind cancelled'); } else onClose?.(); }
        else if (verb === 'reset') { if (section === 'Controls') resetCurrentFight(); else if (section === 'Controller') resetPad(); else resetFeel(); }
      }} />
    </section>
  );
}
