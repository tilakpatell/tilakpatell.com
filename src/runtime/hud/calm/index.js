// The calm screen's parts (the game UI's design, §3.1, §3.2, §7.3 to §7.5, §9, §10.2 to §10.4): each one drawing taking
// plain values and callbacks, built on the sheet's kit's cap and look; their rules pure, a test beside each. Live on
// the universe map (components/universe/UniverseCalm.jsx).
import '../menu/menu.css';
import './calm.css';

export { default as Calm } from './Calm.jsx';
export { default as Word } from './Word.jsx';
export { default as Prompt } from './Prompt.jsx';
export { default as Mark } from './Mark.jsx';
export { default as News } from './News.jsx';
export { default as Voice } from './Voice.jsx';
export { default as Teach } from './Teach.jsx';
export { default as Talk } from './Talk.jsx';
export { default as Wheel } from './Wheel.jsx';
export { PARTS, placeOf, shows, styleOf } from './places.js';
export { KINDS, lifeOf, outOf, queue, step, tell } from './news.js';
export { CAPS_MAX, LESSON_MS, USES, lessonOf, stepTeach, teaching, used, wayOutTaught } from './teach.js';
export { pick, slots } from './wheel.js';
export { again, trackerNews } from './tracker.js';
export { answerCap, promptOf } from './prompt.js';
