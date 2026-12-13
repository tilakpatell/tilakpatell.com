// The gun selects one illustrated exterior. The browser decodes only the current
// destination, and a smaller plate on a tablet. Motion is handled in CSS.
export default function DimensionBackdrop({ place }) {
  return (
    <picture className="rm-vista" aria-hidden="true" key={place}>
      <source media="(max-width: 900px)" srcSet={`/art/curve/${place}-sm.webp`} />
      <img src={`/art/curve/${place}.webp`} alt="" decoding="async" />
    </picture>
  );
}
