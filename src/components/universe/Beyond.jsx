import Rain from './Rain';

// Through the black hole: over the black, the far side's falling code and
// where you're going, while the crew have their say above it. The page
// leaves for it once the plan's time is up; the link is there for anyone
// who can't wait.
export default function Beyond({ far }) {
  return (
    <>
      <Rain />
      <div className="universe-beyond" role="status">
        <p className="universe-beyond-kicker">Through the Maw</p>
        <p className="universe-beyond-text">
          On the far side is a friend’s universe: <a href={far.url}>{far.name}</a>’s portfolio, {far.what}.
        </p>
      </div>
    </>
  );
}
