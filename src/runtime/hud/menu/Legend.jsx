// The legend (the game UI's design, §4.4, A12, A16): one line at a sheet's foot, legend.js's acts, Back first, each a
// cap and a word and a button for a mouse and a finger; “Live” at its end only while the world goes on. By touch
// nothing (the Back is at the head: Back.jsx).
//   Legend({ legend, cut, onAct })   legend: legend.js's legendFor(), each act's cap a cap.js cap
import Cap from './Cap.jsx';

export default function Legend({ legend, cut = 'square', onAct }) {
  if (!legend || legend.back === 'head') return null;
  return (
    <div className="hm-legend">
      {legend.acts.map((a) => (
        <button key={a.verb} type="button" onClick={() => onAct?.(a.verb)}>
          <Cap cap={a.cap} cut={cut} />
          <span>{a.words}</span>
        </button>
      ))}
      {legend.live && <span className="hm-live">Live</span>}
    </div>
  );
}
