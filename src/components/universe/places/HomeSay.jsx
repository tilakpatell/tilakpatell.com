import { useEffect } from 'react';
import Bubble from '../../../runtime/hud/Bubble.jsx';
import { homeVoice } from './voicelines';
import './homeSay.css';

// What someone in a home station says when you press E at them (scene.js’s
// 'homeSay', from homeFolk.js’s say): the HUD kit’s bubble, over the middle
// of the view, where whoever you face stands. It goes by itself once the
// line has had time to be read, or as the next line comes.
//
//   say: { name, line, n }   n: which press it was, so the same line said again shows again
//   onDone(): the bubble gone
const lastsMs = (line) => Math.max(2800, 900 + line.length * 55);

export default function HomeSay({ say, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, lastsMs(say.line));
    return () => clearTimeout(t);
  }, [say.n, say.line, onDone]);
  return <Bubble className="home-say" voice={homeVoice(say.name)} name={say.name} line={say.line} />;
}
