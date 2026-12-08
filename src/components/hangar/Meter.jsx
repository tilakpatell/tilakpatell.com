// The Hangar's two pictures of a number (hangar.css draws them), for the
// Arms, Systems and Powers pages.
//
//   <Meter label value v tone? />  a reading: its name and its value in
//     words, over a bar of ten lit to v (0…1, a whole segment at least
//     while there's any); the words carry it, so the bar is hidden from a
//     screen reader. tone: the bar's colour (a CSS colour), the page's
//     accent when left out.
//   <Pips n of next? />            a row of `of` pips, `n` of them lit, and
//     the one after them marked as next where `next` is set (a tier).

export function Meter({ label, value, v = 0, tone = undefined }) {
  const lit = v > 0 ? Math.max(1, Math.round(v * 10)) / 10 : 0;
  return (
    <div className="hangar-meter">
      <span className="hangar-meter-label">{label}</span>
      <b className="hangar-meter-value">{value}</b>
      <span className="hangar-meter-bar" style={{ '--v': lit, ...(tone ? { '--meter': tone } : null) }} aria-hidden="true" />
    </div>
  );
}

export function Pips({ n, of, next = false }) {
  return (
    <span className="hangar-pips" aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <i key={i} data-on={i < n ? '' : undefined} data-next={next && i === n ? '' : undefined} />
      ))}
    </span>
  );
}
