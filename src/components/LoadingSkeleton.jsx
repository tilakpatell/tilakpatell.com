// Layout-matched, theme-aware loading skeletons shown while lazy pages,
// embedded demos or sheets download. Sheets use role="status" (never
// role="dialog") so assistive tools and checks wait for the real dialog.

export function PageSkeleton({ className = '', label = 'Loading page' }) {
  return (
    <div className={`shell skel-page ${className}`.trim()} data-fallback="" role="status" aria-busy="true" aria-label={label}>
      <div className="max-w-3xl space-y-5">
        <span className="skel skel-eyebrow" aria-hidden="true" />
        <span className="skel skel-title" aria-hidden="true" />
        <span className="skel skel-line w-full max-w-xl" aria-hidden="true" />
        <span className="skel skel-line w-3/4 max-w-md" aria-hidden="true" />
      </div>
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        <div className="skel-card" aria-hidden="true">
          <span className="skel skel-eyebrow" />
          <span className="skel skel-line w-5/6" />
          <span className="skel skel-line w-2/3" />
        </div>
        <div className="skel-card" aria-hidden="true">
          <span className="skel skel-eyebrow" />
          <span className="skel skel-line w-4/5" />
          <span className="skel skel-line w-1/2" />
        </div>
      </div>
    </div>
  );
}

export function StageSkeleton({ minHeight = 320, label = 'Loading demo', className = '' }) {
  return (
    <div className={`skel-stage ${className}`.trim()} style={{ minHeight }} role="status" aria-busy="true" aria-label={label}>
      <span className="skel skel-eyebrow" aria-hidden="true" />
      <span className="skel skel-line w-2/3 max-w-md" aria-hidden="true" />
      <span className="skel skel-line w-1/2 max-w-sm" aria-hidden="true" />
    </div>
  );
}

export function SheetSkeleton({ kind = 'palette', label = 'Loading' }) {
  if (kind === 'list') {
    return (
      <div className="grid gap-3 py-2" role="status" aria-busy="true" aria-label={label}>
        <span className="skel skel-line w-3/4" aria-hidden="true" />
        <span className="skel skel-line w-5/6" aria-hidden="true" />
        <span className="skel skel-line w-2/3" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className={`skel-sheet skel-sheet-${kind}`} role="status" aria-busy="true" aria-label={label}>
      <span className="skel skel-eyebrow" aria-hidden="true" />
      <span className="skel skel-line w-full" aria-hidden="true" />
      <span className="skel skel-line w-4/5" aria-hidden="true" />
      <span className="skel skel-line w-2/3" aria-hidden="true" />
    </div>
  );
}
