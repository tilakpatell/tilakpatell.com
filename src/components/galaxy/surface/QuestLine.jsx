// What you're on, on a world's ground: its name, the step, how far it is
// and (a timed step) how long is left, and the way to give it up. The step's
// words come from the page now and then; the two numbers are written by
// what counts them, into the elements the page holds (`far`: scene.js's
// compass, each frame it changes; `time`: the page's own, once a second), so
// neither draws the page again.
//
//   <QuestLine name text far time left job onDrop />
//   far, time: refs; left: the seconds left as the step began (null: no
//   clock; the page writes each second after into `time`); job: a job's kind
//   (free roam's work: said over its name); onDrop: null where it can't be dropped
export default function QuestLine({ name, text, far, time, left = null, job = null, onDrop = null }) {
  return (
    <div className="surface-quest surface-quest-on" data-job={job ?? undefined}>
      <p className="surface-quest-name">
        {job && <span className="surface-quest-kind">Job · </span>}
        {name}
      </p>
      <p className="surface-quest-step">{text}</p>
      <p className="surface-quest-nums">
        <span ref={far} className="surface-quest-far" />
        {left != null && (
          <span ref={time} className="surface-quest-time">
            {left}s
          </span>
        )}
      </p>
      {onDrop && (
        <button type="button" className="surface-quest-link" onClick={onDrop}>
          Drop it
        </button>
      )}
    </div>
  );
}
