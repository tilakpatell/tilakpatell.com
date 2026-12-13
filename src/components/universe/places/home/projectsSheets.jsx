import { Suspense } from 'react';
import ErrorBoundary from '../../../ErrorBoundary';
import { PROJECT_STAGES } from '../../../../stages';
import { DEMOS } from './projectsDo';
import './projectsSheets.css';

// The Projects station’s sheets (places/HomeUse.jsx opens them, by name): a
// demo at each featured project’s bench (`demo0` …, home/projectsDo.js’s
// DEMOS) and the arcade’s cabinet (`cabinet`). What each shows is the
// project page’s own stage (src/stages/index.js’s PROJECT_STAGES, its first:
// the one that page leads with), fetched only as the sheet opens, with that
// page’s words over it; the cabinet is the Game Boy emulator’s game, at the
// size the site’s front page shows it (its `compact`), so it fits a sheet.
// Opening one is what counts (use:<spot>, the store’s), so a sheet reports
// nothing of its own.

function Stage({ id, compact = false }) {
  const s = PROJECT_STAGES[id]?.[0];
  if (!s) return null;
  return (
    <div className="projects-sheet">
      <p className="projects-sheet-lead">
        <strong>{s.title}</strong> {s.caption}
      </p>
      <div className="projects-sheet-stage" data-sheet-first tabIndex={-1}>
        <ErrorBoundary fallback={<p className="projects-sheet-lead">This demo is on the project’s page.</p>}>
          <Suspense fallback={<p className="projects-sheet-lead">Starting the demo…</p>}>
            <s.C {...(compact ? { compact: true } : {})} />
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  );
}

const demo = (d) => {
  const Sheet = () => <Stage id={d.id} />;
  Sheet.title = d.title;
  Sheet.sub = 'Its demo, at its bench';
  return Sheet;
};

export const Demo0 = demo(DEMOS[0]);
export const Demo1 = demo(DEMOS[1]);
export const Demo2 = demo(DEMOS[2]);

export function Cabinet() {
  return <Stage id="gameboy-emulator" compact />;
}
Cabinet.title = 'The arcade’s cabinet';
Cabinet.sub = 'The Game Boy emulator’s game';
