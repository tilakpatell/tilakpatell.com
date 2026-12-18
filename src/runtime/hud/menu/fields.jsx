// The four fields (the game UI's design, §5), each a row: a switch; a choice (its values side by side when four or
// fewer, else the one chosen between two marks that step it); a slider (a meter in the fight's weights, with its
// figure); an act (a row like the others, its name at full ink in the row's weight, the one primary's in the accent;
// at its end the confirm's cap while it is in focus, by touch none: the row is the button; one that cannot be undone
// in the warning, confirmed by a hold drawn on that cap's outline, A28). Each takes plain values and one callback.
//   Switch({ on, onChange, ...row })
//   Choice({ values, at, onChange, ...row })            onChange(index)
//   Slider({ value, figure, onChange, ...row })        value 0 to 1; onChange(share) from a click or a drag
//   Act({ primary, warn, hold, cap, cut, focus, ...row })   cap: the confirm's, shown in focus;  hold: its share
import Row, { Chev } from './Row.jsx';
import Cap from './Cap.jsx';

export const CHOICE_SIDE = 4;

export function Switch({ on = false, onChange, ...row }) {
  return (
    <Row {...row} onConfirm={() => onChange?.(!on)} aria-pressed={on}>
      <span className="hm-switch" data-on={on || undefined}>
        <span>{on ? 'On' : 'Off'}</span>
        <svg viewBox="0 0 28 16" aria-hidden="true">
          <rect className="hm-s-track" x="0.75" y="0.75" width="26.5" height="14.5" rx="7.25" />
          <circle className="hm-s-knob" cx={on ? 20 : 8} cy="8" r="4.5" />
        </svg>
      </span>
    </Row>
  );
}

export function Choice({ values, at = 0, onChange, ...row }) {
  const pick = (i) => (e) => {
    e.stopPropagation();
    onChange?.(i);
  };
  if (values.length <= CHOICE_SIDE)
    return (
      <Row {...row} group>
        <span className="hm-choice">
          {values.map((v, i) => (
            <button key={v} type="button" aria-pressed={i === at} onClick={pick(i)}>
              {v}
            </button>
          ))}
        </span>
      </Row>
    );
  const n = values.length;
  return (
    <Row {...row} group>
      <span className="hm-step">
        <button type="button" aria-label={`${row.name}: previous`} onClick={pick((at + n - 1) % n)}>
          <Chev left />
        </button>
        <span className="hm-figure">{values[at]}</span>
        <button type="button" aria-label={`${row.name}: next`} onClick={pick((at + 1) % n)}>
          <Chev />
        </button>
      </span>
    </Row>
  );
}

const METER_W = 160;

export function Slider({ value = 0, figure = null, step = 0.05, onChange, ...row }) {
  const v = Math.max(0, Math.min(1, value));
  const x = (v * METER_W).toFixed(1);
  const set = (next) => onChange?.(Math.max(0, Math.min(1, next)));
  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width) set((e.clientX - r.left) / r.width);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      set(v - step);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      set(v + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      set(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      set(1);
    }
  };
  return (
    <Row {...row} group>
      <span
        className="hm-slider"
        role="slider"
        tabIndex={0}
        aria-label={row.name}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={v}
        aria-valuetext={figure ?? undefined}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => e.buttons && at(e)}
      >
        <svg className="hm-meter" viewBox={`0 -7 ${METER_W} 14`} style={{ width: `calc(var(--hm-u) * ${METER_W})`, height: 'calc(var(--hm-u) * 14)' }} aria-hidden="true">
          <path className="hm-m-track" d={`M0 0H${METER_W}`} />
          <path className="hm-m-value" d={`M0 0H${x}`} />
          <path className="hm-m-tick" d={`M${x} -6V6`} />
        </svg>
        {figure != null && <span className="hm-figure">{figure}</span>}
      </span>
    </Row>
  );
}

export function Act({ primary = false, warn = false, hold = null, cap = null, cut = 'square', focus = false, ...row }) {
  return (
    <Row {...row} focus={focus} className="hm-act" data-primary={primary || undefined} data-warn={warn || undefined}>
      {focus && cap ? <Cap cap={cap} cut={cut} hold={hold} /> : null}
    </Row>
  );
}
