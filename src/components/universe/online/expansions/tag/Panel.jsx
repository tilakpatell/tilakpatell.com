// Tag's panel (../PlayTab.jsx): its view (./rules.js) drawn. No game: Play
// tag, or what's needed. A game: who's it, and Stop while it's you.

export default function Panel({ view, act }) {
  const { game } = view;
  if (game)
    return (
      <>
        <p className="play-status" role="status">
          {game.you ? 'You’re it: get within a couple of steps of someone to pass it on' : `${game.name} is it: keep away`}
        </p>
        {game.you && (
          <div className="party-buttons">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('stop')}>
              End the game
            </button>
          </div>
        )}
      </>
    );
  if (view.need) return <p className="party-fine">{view.need}</p>;
  return (
    <div className="party-buttons">
      <button type="button" className="btn btn-primary btn-sm" onClick={() => act('start')}>
        Play tag
      </button>
    </div>
  );
}
