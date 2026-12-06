import { useState } from 'react';
import { CrewTab, PowersTab, SkillsTab } from '../../hangar/shared/pages';
import { CREWS } from '../crews';

// The ground menu's Crew tab (GroundMenu.jsx): how your crew look, and what
// they carry, wherever you are on foot, so a world's menu has the Hangar's
// own pages for them, as the flight menu's Ship tab has them in the air.
// Their looks (the Hangar's Crew: the Wardrobe for Rick and Morty, Walt and
// Jesse; the outfit and the blade for Luke, Artoo, Han and Chewie), their
// two powers and the skill tree. Any of the four crews can be dressed from
// here: the one that flew you down first (`ship`), the others a chip away.
// Loaded when it's first opened (GroundMenu.jsx's lazy), as the Online tab is.
//
//   <CrewBody ship />   ship: the crew flown last (crews.js's ids), or null

const PAGES = [
  ['crew', 'Looks'],
  ['powers', 'Powers'],
  ['skills', 'Skills'],
];
// (the Hangar's own pages, by its tabs' ids: hangar/shared/pages.js, without its panel or the Shipyard's 3D)
const PAGE = { crew: CrewTab, powers: PowersTab, skills: SkillsTab };

export default function CrewBody({ ship = null }) {
  const first = CREWS.some((c) => c.id === ship) ? ship : CREWS[0].id;
  const [which, setWhich] = useState(first);
  const [page, setPage] = useState('crew');
  const Page = PAGE[page];
  return (
    <div className="fm-shiptab fm-crewtab">
      <div className="fm-pages-strip" role="group" aria-label="Whose crew">
        {CREWS.map((c) => (
          <button key={c.id} type="button" className="fm-chip fm-page-tab" aria-pressed={c.id === which} onClick={() => setWhich(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="fm-pages-strip" role="tablist" aria-label="Their looks, powers and skills">
        {PAGES.map(([p, word]) => (
          <button key={p} type="button" role="tab" className="fm-chip fm-page-tab" aria-selected={p === page} onClick={() => setPage(p)}>
            {word}
          </button>
        ))}
      </div>
      <div className="hangar fm-hangar" data-ship={which}>
        <div className="hangar-body" data-tab={page}>
          <Page key={which} ship={which} />
        </div>
      </div>
    </div>
  );
}
