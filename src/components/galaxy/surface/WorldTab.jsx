// The ground menu's World tab (universe/menu/GroundMenu.jsx, the flight
// menu on a galaxy world's ground): where you are and how much of it you
// have found, what you're on, and the ways on that the corner's buttons
// were (the list of things to do and the jobs, each with its key; another
// mode; who you play as; back up to the ship's orbit). Drawn in the menu's
// own parts (its fm- classes), so the crew's dress dresses it. Plain values
// in; each button shuts the menu as it goes (the page's callbacks do).
//
//   <WorldTab world place found places done quests jobs out standing quest hero onList onJobs onModes onLoadout onOrbit />
//   found, places: places found of how many; done, quests: things done of how many; jobs: jobs on the board;
//   out: what you've found out in the free roam, past the world's own places (finds.js; none, no row);
//   standing: where you stand for the world's jobs (jobRank.js's standingOf; null, no row);
//   quest: { name, text } | null, the one you're on; hero: who you play as, by name
// A world outside the galaxy that draws its ground (the Rick and Morty
// planets, through galaxy/shared/hud.js) has its own words and keys for the
// same ways on, and no modes: `listKey` (its list's key), `kit` ({ label,
// key, note }: what Loadout is there, the Hangar), `orbit` (its word for the
// way back up); `onModes` null leaves that one out.
// `emotes` ([{ id, name }]) and `onEmote(id)`: the emotes as buttons, for a
// touch screen, which has no key to hold for the wheel.

export default function WorldTab({ world, place, found = 0, places = 0, done = 0, quests = 0, jobs = 0, out = 0, standing = null, quest = null, hero = '', onList = null, onJobs = null, onModes = null, onLoadout = null, onOrbit, listKey = 'Q', kit = null, orbit = 'Back to orbit', emotes = null, onEmote = null }) {
  return (
    <div className="fm-world">
      <section className="fm-set" aria-label="Where you are">
        <h3 className="fm-h">{world}</h3>
        <p className="fm-title">{place}</p>
        <dl className="fm-stats">
          <div>
            <dt>Places found</dt>
            <dd>
              {found} of {places}
            </dd>
          </div>
          {quests > 0 && (
            <div>
              <dt>Things done</dt>
              <dd>
                {done} of {quests}
              </dd>
            </div>
          )}
          {out > 0 && (
            <div>
              <dt>Found further out</dt>
              <dd>{out}</dd>
            </div>
          )}
          {standing && (
            <div>
              <dt>Standing</dt>
              <dd>
                {standing.name}
                {standing.next && (
                  <span className="fm-muted">
                    {' '}
                    · {standing.next.left} more {standing.next.left === 1 ? 'job' : 'jobs'} to {standing.next.name}
                  </span>
                )}
              </dd>
            </div>
          )}
        </dl>
        {quest && (
          <p className="fm-text">
            <span className="fm-muted">On now: </span>
            <b>{quest.name}</b>. {quest.text}
          </p>
        )}
      </section>
      <section className="fm-set" aria-label="Down here">
        <h3 className="fm-h">Down here</h3>
        <div className="fm-world-acts">
          {onList && (
            <button type="button" className="fm-btn" onClick={onList}>
              <kbd className="hud-cap">{listKey}</kbd> Things to do
              <span className="fm-muted">
                {done}/{quests}
              </span>
            </button>
          )}
          {onJobs && (
            <button type="button" className="fm-btn" onClick={onJobs}>
              <kbd className="hud-cap">J</kbd> Jobs
              <span className="fm-muted">{jobs}</span>
            </button>
          )}
          {onModes && (
            <button type="button" className="fm-btn" onClick={onModes}>
              Change mode
            </button>
          )}
          {onLoadout && (
            <button type="button" className="fm-btn" onClick={onLoadout}>
              {kit?.key && <kbd className="hud-cap">{kit.key}</kbd>}
              {kit?.label ?? 'Loadout'}
              <span className="fm-muted">{kit?.note ?? hero}</span>
            </button>
          )}
        </div>
        <button type="button" className="fm-btn fm-primary" onClick={onOrbit}>
          {orbit}
        </button>
        {emotes?.length > 0 && onEmote && (
          <>
            <h3 className="fm-h fm-world-sub">Emote</h3>
            <div className="fm-world-acts">
              {emotes.map((e) => (
                <button key={e.id} type="button" className="fm-chip" onClick={() => onEmote(e.id)}>
                  {e.name}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
