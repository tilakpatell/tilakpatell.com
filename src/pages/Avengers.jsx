import { useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import Archive from '../components/avengers/page/Archive';
import Ledger from '../components/avengers/page/Ledger';
import Masthead from '../components/avengers/page/Masthead';
import Premise from '../components/avengers/page/Premise';
import Stones from '../components/avengers/page/Stones';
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

      <section id="dd-ways" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-ways-title">
        <p className="eyebrow">Ways in</p>
        <h2 id="dd-ways-title" className="title dd-h2">
          Go there
        </h2>
        <div className="dd-ways">
          <article className="dd-way">
            <div className="dd-way-plan" aria-hidden="true">
              {LINKS.map((l, i) => (
                <span key={l.slug} style={{ '--i': i }}>
                  {l.slug}
                </span>
              ))}
            </div>
            <div className="dd-way-text">
              <p className="dd-way-kind">In 3D · on foot</p>
              <h3 className="dd-way-name">The compound</h3>
              <p className="dd-way-what">
                Avengers HQ, upstate: {LINKS.length} doors and a game behind each. Six stones are in there to be won back, and each one held is a front.
              </p>
              <p className="dd-way-held">
                {earned.length} of {state.total} held
              </p>
              <Link to={HQ_HOME} className="btn btn-primary">
                Open the compound
              </Link>
            </div>
          </article>
        </div>
      </section>

      <Premise />
      <Ledger />
      <Stones earned={earned} />
      <Archive />

      <section className="shell section-last pt-6" aria-label="Elsewhere">
        <p className="eyebrow">Elsewhere</p>
        <WorldSwitcher className="mt-6" />
        <p className="dd-credits mt-10">
          The two Earths are NASA’s Blue Marble and Black Marble; the rock between them is the universe map’s asteroid, the site’s own, made with Meshy; the clock and the strands are drawn in code, and the words are the site’s own. The Avengers and everything of theirs are Marvel’s, and on screen Marvel Studios’; this is a fan’s tribute, not affiliated with either.
        </p>
      </section>
    </div>
  );
}
