// The calm screen's layer (the game UI's design, §3.1, §3.2): the one overlay the parts stand in, over the picture,
// taking the kit's look (its scale, accent and face: menu/look.js) and lending its tokens to the caps. It draws
// nothing of its own: no panel, no box. Each part stands where places.js says, and only where it shows.
//   Calm({ look, children })
export default function Calm({ look, children }) {
  return (
    <div className="hm-root hc-root" style={look?.vars}>
      {children}
    </div>
  );
}
