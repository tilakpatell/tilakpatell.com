import PageTitle from './PageTitle';
import { Waypoint } from './ui';

// The head of a Classic page, on one rhythm (Contact and Changes are the
// reference): the page's top, the eyebrow, the title 24px under it, the lead
// 24px under that, and 48px to what follows. A page sets its title's size
// (`titleClassName`), may put something before the words (`before`, such as a
// way back) or beside them (`aside`, with `layout` the grid or flex the two
// share), and adds what follows the lead as children. `shell: false` is for a
// page whose column already holds the head, `waypoint: false` for one with no
// route line.
export default function PageHeader({ eyebrow, title, titleClassName = 'display-1', lead, leadClassName = 'max-w-2xl', before, aside, layout = '', className = '', shell = true, waypoint = true, theme, children }) {
  const words = (
    <div className="relative">
      {waypoint && <Waypoint top="0.6rem" />}
      <p className="eyebrow">{eyebrow}</p>
      <PageTitle className={`display mt-6 ${titleClassName}`}>{title}</PageTitle>
      {lead && <p className={`lead mt-6 ${leadClassName}`}>{lead}</p>}
      {children}
    </div>
  );
  return (
    <header data-theme-section={theme} className={`${shell ? 'shell ' : ''}relative z-10 pb-12 pt-[var(--page-top)] ${className}`}>
      {before}
      {aside ? (
        <div className={layout}>
          {words}
          {aside}
        </div>
      ) : (
        words
      )}
    </header>
  );
}
