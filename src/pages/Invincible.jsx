import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAchievements } from '../components/Achievements';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import Sky from '../components/invincible/Sky';
import Versus from '../components/invincible/Versus';
import Run from '../components/invincible/Run.jsx';
import Quiz from '../components/invincible/Quiz.jsx';
import { EPISODES, HITS_TO_BREAK, figureSrc, sfxFor, standing, wearOf } from '../components/invincible/rules';
import { audioContext } from '../lib/audio';
import { jumpTo } from '../lib/anchors';
import { useDocumentTitle, useReducedMotion } from '../lib/hooks';
import '@fontsource/bebas-neue/400.css';
import '../components/invincible/invincible.css';

const sfx = () => import('../lib/sfx');
const sound = (name) => {
  audioContext(); // inside the press, so the sound may play
  sfx().then((s) => s[name]?.());
};

// what the title says about itself, by how it is holding up
const HOLDING = {
  holding: 'It holds.',
  cracking: 'It’s cracking.',
  going: 'It’s going.',
  broken: 'Broken. Mostly.',
};

// The story so far: the comic's set-up in five panels, in the page's own
// words; figs: the figures in each, [file, pose]
const PANELS = [
  { sfx: 'FWOOM', wide: true, figs: [['nolan', 'stand']], text: 'Earth has a protector, Omni-Man. He has kept it safe for as long as anyone remembers, and has never once lost a fight.' },
  { sfx: null, figs: [['mark', 'stand']], text: 'His son Mark is seventeen when it starts, in #1: the strength first, the flying later, and badly.' },
  { sfx: 'KRAK', figs: [['mark', 'lose']], text: 'A suit, a name, and a first few weeks of being put through walls by people who have done this longer.' },
  { sfx: null, figs: [['nolan', 'win']], text: 'Then, in #7, the Guardians of the Globe are found dead, and the one man strong enough to have done it is the last anyone would suspect.' },
  { sfx: 'THOOM', wide: true, figs: [['thragg', 'stand'], ['mark', 'win']], text: 'What Nolan really is, where he comes from and what his people want with Earth takes 144 issues to settle. Read them; then watch the show.' },
];

const TICKER = ['Flight', 'Strength', 'Speed', 'Healing', 'A very long life', 'A family secret', 'A lot of broken buildings'];

// Invincible: a comic-book page for the comic and the show made of it. The
// title takes a punch, the files settle who wins, the run scrubs from #1
// to #144, the quiz asks what you know, and the season's cards get
// rougher as it goes. The figures are the site's own models, photographed
// (scripts/inv-figures.mjs).
export default function Invincible() {
  useDocumentTitle('Invincible');
  const reduced = useReducedMotion();
  const { unlock } = useAchievements();
  const sky = useRef(null);
  const hero = useRef(null);
  const [hits, setHits] = useState(0);
  const [words, setWords] = useState([]); // the sound words on screen: { id, x, y, word }
  const [shake, setShake] = useState(0);
  const shook = useRef(0);
  const wordId = useRef(0);
  const fades = useRef([]);
  useEffect(
    () => () => {
      clearTimeout(shook.current);
      fades.current.forEach(clearTimeout);
    },
    [],
  );

  // the page's own look (invincible.css), and its corners (themes.js)
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.world = 'invincible';
    return () => delete root.dataset.world;
  }, []);

  const state = standing(hits);
  const broken = state === 'broken';

  // a hit at (x, y) in the hero's own pixels
  const hitAt = (x, y) => {
    if (broken) return;
    const n = hits;
    sky.current?.hit(x, y, n);
    const id = ++wordId.current;
    setWords((w) => [...w.slice(-3), { id, x, y, word: sfxFor(n) }]);
    // (a timer, not the animation's end: with less motion there is no animation)
    fades.current.push(setTimeout(() => setWords((all) => all.filter((x) => x.id !== id)), 900));
    setHits(n + 1);
    if (n + 1 >= HITS_TO_BREAK) {
      sound('crumble');
      unlock?.('cracked');
    } else sound(n % 2 ? 'knock' : 'stone');
    if (!reduced) {
      setShake(n + 1 >= HITS_TO_BREAK ? 2 : 1);
      clearTimeout(shook.current);
      shook.current = setTimeout(() => setShake(0), n + 1 >= HITS_TO_BREAK ? 700 : 380);
    }
  };

  const onSkyPress = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('a, button')) return;
    const box = hero.current.getBoundingClientRect();
    hitAt(e.clientX - box.left, e.clientY - box.top);
  };

  // the button's hit lands somewhere round the title
  const onHitButton = () => {
    const box = hero.current.getBoundingClientRect();
    const r = Math.random;
    hitAt(box.width * (0.2 + r() * 0.6), box.height * (0.18 + r() * 0.4));
  };

  const heal = () => {
    sky.current?.heal();
    setHits(0);
    setWords([]);
    fades.current.forEach(clearTimeout);
    fades.current = [];
    sound('ding');
  };

  return (
    <div className="inv-page">
      <header ref={hero} className="inv-hero" data-state={state} data-shake={shake || undefined} onPointerDown={onSkyPress}>
        <Sky ref={sky} reduced={reduced} />
        <div className="inv-halftone" aria-hidden="true" />
        <div className="inv-flash" key={hits} aria-hidden="true" />
        <img className="inv-flyby" src={figureSrc('mark', 'fly')} alt="" width="640" height="320" decoding="async" aria-hidden="true" />
        {words.map((w) => (
          <span key={w.id} className="inv-sfx" style={{ left: w.x, top: w.y }} aria-hidden="true">
            {w.word}
          </span>
        ))}

        <div className="shell inv-hero-inner">
          <p className="eyebrow inv-eyebrow">Invincible · a fan’s page</p>
          <h1 className="inv-title" aria-label="Invincible" style={{ '--hits': Math.min(hits, HITS_TO_BREAK) }}>
            <span className="inv-title-top" aria-hidden="true">
              INVINCIBLE
            </span>
            <span className="inv-title-bottom" aria-hidden="true">
              INVINCIBLE
            </span>
          </h1>
          <p className="inv-lead">Seventeen, half alien and the son of the strongest man on Earth. Nothing about that goes the way he thinks it will.</p>
          <div className="inv-actions">
            {broken ? (
              <button type="button" className="btn btn-primary" onClick={heal}>
                Patch it up
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onHitButton}>
                Hit it
              </button>
            )}
            <a href="#inv-versus" className="btn btn-ghost inv-btn-ghost" onClick={(e) => jumpTo(e, 'inv-versus')}>
              Who wins?
            </a>
            <Link to="/" className="btn btn-ghost inv-btn-ghost">
              Back to the site
            </Link>
          </div>
          <p className="inv-count" aria-live="polite">
            <span className="inv-count-n">{Math.min(hits, HITS_TO_BREAK)}</span>
            <span className="inv-count-of">/ {HITS_TO_BREAK}</span> {HOLDING[state]}
            {!broken && hits === 0 && <span className="inv-count-hint"> Click the sky.</span>}
          </p>
        </div>
      </header>

      <div className="inv-ticker" aria-hidden="true">
        <div className="inv-ticker-row">
          {[0, 1].map((k) => (
            <span key={k} className="inv-ticker-run">
              {TICKER.map((t) => (
                <span key={t}>
                  {t}
                  <b>✶</b>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <section className="shell py-14 md:py-20" aria-labelledby="inv-story-title">
        <h2 id="inv-story-title" className="inv-h2">
          The story so far
        </h2>
        <ol className="inv-panels">
          {PANELS.map((p, i) => (
            <li key={i} className="inv-panel" data-wide={p.wide || undefined} style={{ '--i': i }}>
              <div className="inv-panel-art" aria-hidden="true">
                <span className="inv-panel-lines" />
                {p.figs.map(([id, pose], k) => (
                  <img key={k} className="inv-panel-fig" data-k={k} src={figureSrc(id, pose)} alt="" width="400" height="500" loading="lazy" decoding="async" />
                ))}
                {p.sfx && <span className="inv-panel-sfx">{p.sfx}</span>}
              </div>
              <p className="inv-panel-caption">{p.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="inv-versus" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="inv-versus-title">
        <h2 id="inv-versus-title" className="inv-h2">
          The files. Who wins?
        </h2>
        <p className="lead mt-4 max-w-[56ch]">Ten of the comic’s people, three numbers each. Press two cards to put them in the corners, then Fight: power, speed, then who can take a hit. Or let the page pick.</p>
        <div className="mt-10">
          <Versus reduced={reduced} onRound={(i) => sound(i % 2 ? 'stone' : 'knock')} onResult={() => (sound('drum'), unlock?.('matchup'))} />
        </div>
      </section>

      <section id="inv-run" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="inv-run-title">
        <h2 id="inv-run-title" className="inv-h2">
          The run, #1 to #144
        </h2>
        <p className="lead mt-4 max-w-[60ch]">Fifteen years of a monthly comic, from January 2003 to February 2018: Robert Kirkman wrote all of it, Cory Walker drew the start, Ryan Ottley most of the rest. Drag through it.</p>
        <div className="mt-10">
          <Run onMoment={() => sound('knock')} />
        </div>
      </section>

      <section className="shell py-14 md:py-20" aria-labelledby="inv-quiz-title">
        <h2 id="inv-quiz-title" className="inv-h2">
          Pop quiz
        </h2>
        <p className="lead mt-4 max-w-[56ch]">Eight questions on the comic. Everything you need is somewhere on this page.</p>
        <div className="mt-10">
          <Quiz onAnswer={(right) => sound(right ? 'ding' : 'stone')} onDone={(score, of) => (sound('drum'), score === of && unlock?.('fullrun'))} />
        </div>
      </section>

      <section className="py-14 md:py-20" aria-labelledby="inv-season-title">
        <div className="shell">
          <h2 id="inv-season-title" className="inv-h2">
            Season one, a card an episode
          </h2>
          <p className="lead mt-4 max-w-[60ch]">On Prime Video since 25 March 2021: four seasons so far, a fifth from 17 February 2027. Like the show’s own, the cards have a worse time of it every week.</p>
        </div>
        <ol className="inv-season" aria-label="The first season’s episodes">
          {EPISODES.map((e) => (
            <li key={e.n} className="inv-ep" style={{ '--ep': e.colour, '--wear': wearOf(e.n) }}>
              <span className="inv-ep-n">Episode {e.n}</span>
              <span className="inv-ep-title">{e.title}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="shell section-last pt-6" aria-label="Elsewhere">
        <div className="inv-outro">
          <p className="inv-h2">That’s the page.</p>
          <p className="lead max-w-[52ch]">The show’s planet is in the universe too, war-worn, with the city round the crater.</p>
          <WorldSwitcher className="mt-6" />
        </div>
        <p className="inv-credits mt-10">The figures are the site’s own models of the cast, made with Meshy AI and photographed for this page; the sky, the cracks, the panels and the cards are drawn in code. Invincible is Robert Kirkman’s, Cory Walker’s and Ryan Ottley’s, published by Image Comics under Skybound, and on screen Amazon’s; this is a fan’s tribute, not affiliated with any of them.</p>
      </section>
    </div>
  );
}
