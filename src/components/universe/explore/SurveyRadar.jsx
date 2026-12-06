import { useRef, useState } from 'react';
import { CloseButton } from '../../ui';
import { EXPLORE, THINGS } from '../words';
import './surveyRadar.css';

// The native button sits over the existing radar canvas. Keyboard flight still
// uses Z. A keyboard-focused button also keeps its native Space activation.
const keepSpace = (event) => {
  if (event.key === ' ' && event.target.matches(':focus-visible')) event.stopPropagation();
};

export default function SurveyRadar({ pulse = null, cooling = false, onScan, onCourse, onDismiss }) {
  const trigger = useRef(null);
  const [declined, setDeclined] = useState(null);
  const survey = pulse?.survey;
  const next = survey?.next;
  const complete = survey?.total > 0 && survey.scanned === survey.total;
  const dismiss = (event) => {
    onDismiss();
    if (event.detail === 0) trigger.current?.focus({ preventScroll: true });
  };
  let reading = 'No new returns';
  if (pulse?.paid > 0) reading = `+${pulse.paid.toLocaleString('en-GB')} data`;
  if (complete && survey.bank > 0) reading = `Sell ${survey.bank.toLocaleString('en-GB')} data at a station`;
  if (pulse && declined === pulse) reading = 'Course unavailable. Try again.';
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="survey-scan"
        aria-label="Scan sector"
        aria-keyshortcuts="Z"
        aria-disabled={cooling}
        title={cooling ? 'Scanner charging' : 'Scan sector (Z)'}
        onClick={(event) => {
          // A mouse or touch pilot keeps Space for boost after tapping the radar.
          if (event.detail > 0) event.currentTarget.blur();
          if (!cooling) onScan();
        }}
        onKeyDown={keepSpace}
      >
        <span aria-hidden="true">{cooling ? 'Charging' : 'Scan'}</span>
      </button>
      <div className={pulse ? 'survey-readout hud-glass' : 'sr-only'} onKeyDown={keepSpace}>
        <span className="survey-result" role="status" aria-atomic="true">
          {pulse && (
            <>
              <strong>{complete ? 'Sector surveyed' : survey?.total ? `${survey.scanned} of ${survey.total} systems scanned` : 'Sector scan'}</strong>
              <small>{reading}</small>
              {pulse.ore?.length > 0 && <small className="survey-ore">{EXPLORE.ore(pulse.ore.map((f) => `${f.name}${THINGS.graded(f.grade)}`).join(', '))}</small>}
            </>
          )}
        </span>
        {next && (
          <button
            type="button"
            className="survey-course"
            aria-label={`Set course to ${next.name}`}
            onClick={(event) => {
              if (onCourse(next.id)) dismiss(event);
              else {
                setDeclined(pulse);
                if (event.detail > 0) event.currentTarget.blur();
              }
            }}
          >
            <span>Set course</span> <strong>{next.name}</strong>
          </button>
        )}
        {pulse?.ore?.filter((f) => f.grade === 'rich').map((f) => (
          <button
            key={f.id}
            type="button"
            className="survey-course survey-ore-course"
            aria-label={`Set course to ${f.name}, rich ore`}
            onClick={(event) => {
              if (onCourse(f.id)) dismiss(event);
              else {
                setDeclined(pulse);
                if (event.detail > 0) event.currentTarget.blur();
              }
            }}
          >
            <span>Set course</span> <strong>{`${f.name}${THINGS.graded(f.grade)}`}</strong>
          </button>
        ))}
        {pulse && <CloseButton label="Dismiss survey" onClick={dismiss} />}
      </div>
    </>
  );
}
