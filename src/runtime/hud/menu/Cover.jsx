// A cover (the game UI's design, §3.4, §3.9, A7, A26): the menu or the map has the screen. The held picture is drawn
// once by the scene (out of focus in its own pass where the tier allows, never a filter on the page) and comes in as a
// picture; the keel's dark at 0.86 over it, 0.90 and no picture while the world goes on (live). Its rows lie on it in
// one column no wider than 1,120 u, with no box: a head (a title, a note; by touch the Back left of the title), the
// tabs, the body (a tab's body cross-fades in 120 ms: fading), the legend.
//   Cover({ title, note, held, live, look, tabs, legend, onBack, onAct, touch, fading, away, children })
//     tabs: a <Tabs> element;  legend: legend.js's legendFor()
import Back from './Back.jsx';
import Legend from './Legend.jsx';

export default function Cover({ title, note = null, held = null, live = false, look, tabs = null, legend = null, onBack, onAct, touch = false, fading = false, away = false, children }) {
  return (
    <div className="hm-root hm-cover" role="dialog" aria-modal="true" aria-label={title} data-live={live || undefined} data-away={away || undefined} style={look?.vars}>
      {held && !live && <img className="hm-held" alt="" src={held} />}
      <div className="hm-column">
        <div className="hm-head">
          <div className="hm-titlerow">
            {touch && <Back onBack={onBack} />}
            <h2 className="hm-title">{title}</h2>
          </div>
          {note && <span className="hm-note">{note}</span>}
        </div>
        {tabs ?? <div />}
        <div className="hm-body" data-fading={fading || undefined}>
          {children}
        </div>
        {touch ? <div /> : <Legend legend={legend} cut={look?.cut} onAct={onAct} />}
      </div>
    </div>
  );
}
