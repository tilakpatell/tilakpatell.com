import { useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import Archive from '../components/avengers/page/Archive';
import Ledger from '../components/avengers/page/Ledger';
import Masthead from '../components/avengers/page/Masthead';
import Premise from '../components/avengers/page/Premise';
import Saga from '../components/avengers/page/Saga.jsx';
import Stones from '../components/avengers/page/Stones';
import Wreck from '../components/avengers/page/Wreck.jsx';
import { reading, stoneDeeds } from '../components/avengers/clock/rules';
import { useStones } from '../components/avengers/hq/stones';
import { HQ_HOME, LINKS } from '../components/avengers/world/links';
import WorldSwitcher from '../components/worlds/WorldSwitcher';
import { useDocumentTitle, useReducedMotion } from '../lib/hooks';
import '@fontsource/bebas-neue/400.css';
import '../styles/lazy/doomsday.css';

// Avengers: Doomsday, the Marvel world's page, at /avengers: where flying
// into the planet too fast crashes the ship (universes.js's crashTo), and
// where everything to read lives. Top to bottom: the masthead (two Earths
// meeting in 3D, as near as the clock says, and the clock, which moves only
// by the fronts the visitor holds), the ways in, the premise, the ledger of
// worlds, the stones and the archive. No one's likeness: below the masthead
// the page is HTML and SVG, in the site's own words
// (docs/superpowers/specs/2026-12-13-marvel-citadel-design.md, §4.3; the
// masthead in 3D: docs/decisions/2026-12-13-the-doomsday-masthead-in-3d.md).
const COMPOUND_STILL = '/avengers/compound.webp';

export default function Avengers() {
  useDocumentTitle('Avengers: Doomsday');
  const reduced = useReducedMotion();
  const earned = useStones();
  const state = reading(stoneDeeds(earned));
  // the Marvel world's night (styles/extras.css), while the Stark theme is on
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.world = 'avengers';
    return () => delete root.dataset.world;
  }, []);

  return (
    <div className="dd-page">
      <Masthead state={state} reduced={reduced} />
      <Wreck reduced={reduced} />

      <section id="dd-ways" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-ways-title">
        <p className="eyebrow">Ways in</p>
        <h2 id="dd-ways-title" className="title dd-h2">
          Go there
        </h2>
        <div className="dd-ways">
          <article className="dd-way">
            <figure className="dd-way-still">
              {/* a frame of the compound as the site draws it (scripts/hq-world-check.mjs's high shot with EMPTY=1, no figure in it), never a film's */}
              <img src={COMPOUND_STILL} alt="The compound from the air, as the site draws it in 3D: the gatehouse in red, white and blue, two jets on the landing pad, flags by the path and the hangar beyond, woods all round." width="1080" height="608" loading="lazy" decoding="async" />
            </figure>
            <div className="dd-way-text">
              <p className="dd-way-kind">In 3D · on foot · {LINKS.length} doors</p>
              <h3 className="dd-way-name">The compound</h3>
              <p className="dd-way-what">Avengers HQ, upstate. Swing it as Spider-Man; behind each door is a game, and the six stones are won back among them. Each stone held is a front held, and the clock above moves for it.</p>
              <p className="dd-way-held">
                <span>{earned.length}</span> of {state.total} held
              </p>
              <Link to={HQ_HOME} className="btn btn-primary">
                Open the compound
              </Link>
            </div>
          </article>
        </div>
      </section>

      <Premise />
      <Saga />
      <Ledger />
      <Stones earned={earned} />
      <Archive />

      <section className="shell section-last pt-6" aria-label="Elsewhere">
        <p className="eyebrow">Elsewhere</p>
        <WorldSwitcher className="mt-6" />
        <p className="dd-credits mt-10">
          The two Earths are NASA’s Blue Marble and Black Marble; the rock between them is the universe map’s asteroid, the site’s own, made with Meshy; the clock, the strands and the saga’s line are drawn in code, and the words are the site’s own. The compound’s picture is a frame of the site’s own 3D compound, with no one in it; the makers of its models are credited on the compound’s page. The release dates are the first in the United States. The Avengers and everything of theirs are Marvel’s, and on screen Marvel Studios’; this is a fan’s tribute, not affiliated with either.
        </p>
      </section>
    </div>
  );
}
