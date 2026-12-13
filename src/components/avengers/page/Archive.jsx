import ClipBoard from '../../worlds/ClipBoard';
import Scenes from '../../worlds/Scenes';
import WorldPhotos from '../../worlds/WorldPhotos';
import { hasPhotos, hasScenes } from '../../worlds/media';
import { BOARD, ON_DISPLAY, SCENES } from './files';

// The archive, closed until asked for: the soundboard, scenes from the films
// and the props on display. It was on the compound's page; everything to
// read or play back lives here now.
export default function Archive() {
  return (
    <details id="dd-archive" className="dd-archive shell py-14 md:py-20">
      <summary>
        <h2 id="dd-archive-title" className="title dd-h2">
          Archive
        </h2>
        <span className="text-sm text-muted">The soundboard, scenes from the films and the props on display</span>
      </summary>
      <section className="mt-10" aria-labelledby="dd-board-title">
        <h3 id="dd-board-title" className="dd-h3">
          Soundboard
        </h3>
        <p className="lead mt-4 max-w-[54ch]">From the films, a line at a time.</p>
        <ClipBoard className="mt-8" clips={BOARD} />
      </section>
      {hasScenes(SCENES) && (
        <section className="mt-14" aria-labelledby="dd-scenes-title">
          <h3 id="dd-scenes-title" className="dd-h3">
            From the films
          </h3>
          <div className="mt-8">
            <Scenes names={SCENES} />
          </div>
        </section>
      )}
      {hasPhotos(ON_DISPLAY) && (
        <section className="mt-14" aria-labelledby="dd-display-title">
          <h3 id="dd-display-title" className="dd-h3">
            On display
          </h3>
          <p className="lead mt-4 max-w-[54ch]">Props, replicas and a theme park, out in the real world.</p>
          <div className="mt-8">
            <WorldPhotos items={ON_DISPLAY} />
          </div>
        </section>
      )}
    </details>
  );
}
