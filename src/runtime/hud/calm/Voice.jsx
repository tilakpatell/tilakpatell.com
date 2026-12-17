// The voice (the game UI's design, §7.4 with A5): top left, the speaker's name in the accent at the label's size, the
// line under it at the prompt's size, two lines at most; when it is calm their face beside it, a round picture of
// 40 u: a picture, as a cap is a cap, not a panel. No card. In a fight the face leaves and the line stays.
//   Voice({ who, words, face, calm })   face: the picture's URL
import { placeOf, styleOf } from './places.js';
import Word from './Word.jsx';

export default function Voice({ who, words, face = null, calm = true }) {
  if (!words) return null;
  return (
    <div className="hc-voice" style={styleOf(placeOf('voice'))}>
      {calm && face && <img className="hc-face" src={face} alt="" />}
      <span className="hc-lines">
        <Word role="accent">{who}</Word>
        <Word size="prompt" role="name" wrap>
          {words}
        </Word>
      </span>
    </div>
  );
}
