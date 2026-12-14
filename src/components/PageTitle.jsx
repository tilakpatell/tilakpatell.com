import { useState } from 'react';
import { usePageActive } from '../lib/page';
import { settled } from './pageTitleClass';

// A page's title: its h1 while it's the page on the address, and an h2
// while it's one of the others in the feed (components/feed), so a document
// has one h1 however many pages are on the screen. (The themes that dress
// a page's title find it by data-page-title, h1 or h2.)
//
// The swap is a new element, so its entrance (`.hero-in`) would play again
// as the feed passes the page; it plays once, as the page comes in, and a
// title swapped in after that arrives settled.
export default function PageTitle({ className, ...props }) {
  const active = usePageActive();
  const [was, setWas] = useState(active);
  const [swapped, setSwapped] = useState(false);
  if (active !== was) {
    setWas(active);
    setSwapped(true);
  }
  const Tag = active ? 'h1' : 'h2';
  const cls = swapped ? settled(className) : className;
  return <Tag data-page-title="" {...props} className={cls} />;
}
