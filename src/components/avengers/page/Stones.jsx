import { Link } from 'react-router-dom';
import { STONES } from '../../interests/stones';
import { hasEarned } from '../hq/stones';
import { HQ_HOME, LINKS } from '../world/links';
import { SOUL_DOORS, STONE_DOORS, STONE_FILES, STONES_END } from './files';

// The six stones: what each was and did, and beside it whether the visitor
// has won it back in the compound's games (`earned`, from ../hq/stones.js's
// useStones), with the door it is behind where it is not. A stone held is a
// front held (../clock/rules.js).

const gem = (id) => STONES.find((s) => s.id === id);
const door = (slug) => LINKS.find((l) => l.slug === slug);

export default function Stones({ earned }) {
  return (
    <section id="dd-stones" className="shell scroll-mt-24 py-14 md:py-20" aria-labelledby="dd-stones-title">
      <p className="eyebrow">The stones</p>
      <h2 id="dd-stones-title" className="title dd-h2">
        Six, and none left
      </h2>
      <p className="lead mt-4 max-w-[60ch]">{STONES_END}</p>
      <p className="mt-3 max-w-[60ch] text-sm text-muted">
        The compound keeps its own six, one behind each game. {earned.length === 0 ? 'You hold none yet.' : earned.length === STONE_FILES.length ? 'You hold them all.' : `You hold ${earned.length} of ${STONE_FILES.length}.`}
      </p>
      <ul className="dd-stones dd-night">
        {STONE_FILES.map((file) => {
          const look = gem(file.id);
          const held = earned.includes(file.id);
          // (the Soul Stone is two halves, a game each: only the doors still shut are named)
          const doors = STONE_DOORS[file.id].filter((slug) => !SOUL_DOORS[slug] || !hasEarned(SOUL_DOORS[slug]));
          const half = doors.length < STONE_DOORS[file.id].length;
          return (
            <li key={file.id} className="dd-stone" data-held={held ? '' : undefined} style={{ '--stone': look.color, '--stone-light': look.light, '--stone-dark': look.dark }}>
              <span className="dd-gem" aria-hidden="true" />
              <div>
                <h3 className="dd-stone-name">{look.name}</h3>
                <p className="dd-stone-was">
                  {file.was} {file.did}
                </p>
                <p className="dd-stone-state">
                  {held ? (
                    'Won back. A front held.'
                  ) : (
                    <>
                      {half ? 'Half won. Behind ' : 'Not held. Behind '}
                      {doors.map((slug, i) => (
                        <span key={slug}>
                          {i > 0 && ' and '}
                          <Link to={`${HQ_HOME}/${slug}`}>{door(slug).game}</Link>
                        </span>
                      ))}
                      .
                    </>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
