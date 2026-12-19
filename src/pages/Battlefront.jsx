import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { wayBack } from '../components/battlefront';
import { useDocumentTitle } from '../lib/hooks';
import { useInWorld } from '../components/universe/online/useOnline';
import { engineOnly } from '../components/battlefront/engine.js';
import { advice, engineSupport, probeAdapter, probeBrowser } from '../lib/bf2web/engineSupport.js';
import play from '../data/bf2web/play.json';
import { IconChip } from '../components/icons';
import { wayOut } from '../components/worlds/worlds';
import { classicPathFor, universePathFor } from '../lib/view';
import { WORDS } from '../lib/words';
import '../components/worlds/worldgate.css';

// Battlefront is bf2-web's engine and game only (the owner, 2026-10-29): `/battlefront` and `/battlefront/<level>[/<mode>]`
// all open the engine's own page, which has the game's front end, levels and modes (docs/decisions/2026-10-28-hoth-on-
// bf2-web.md). The browser itself opens it, because its headers isolate it for the engine's threads. Where the engine can't
// run, the page says why, and no other world stands in. A galaxy world's ?from= goes on, so the engine's menu and end of
// round lead back there.
export default function Battlefront() {
  const { level } = useParams();
  const { search, pathname } = useLocation();
  const back = wayBack(search);
  useDocumentTitle(level ? `Battlefront · ${level[0].toUpperCase()}${level.slice(1)}` : 'Battlefront');
  useInWorld(); // (a full-screen game: no page pointers over it)
  // (the adapter's features and limits, read once, asynchronously, held to what the build's programs need: play.json's needs)
  const [adapter, setAdapter] = useState(null);
  useEffect(() => {
    if (adapter) return undefined;
    let live = true;
    probeAdapter(undefined, Object.keys(play.needs?.limits ?? {}))
      .then((a) => live && setAdapter(a))
      .catch(() => live && setAdapter({ hasAdapter: false, features: [], limits: {} }));
    return () => {
      live = false;
    };
  }, [adapter]);
  const support = adapter && engineSupport({ ...probeBrowser(window), ...adapter }, { beforeIsolation: true, needs: play.needs ?? null });
  const engine = engineOnly({ level: level ?? 'hoth', play, support, back });
  useEffect(() => {
    if (engine.go) window.location.assign(engine.go);
  }, [engine.go]);
  if (engine.unavailable) {
    // (the unfit card's drawing, components/worlds/UnfitCard.jsx: one card, centred, with both ways out; the engine's
    // own list of what is missing is there for whoever wants it, folded)
    const out = wayOut(pathname);
    const other = out.label === WORDS.classicSite ? { label: WORDS.universeMap, to: universePathFor(pathname) } : { label: WORDS.classicSite, to: classicPathFor(pathname) };
    return (
      <section className="world-unfit dark-scope bf-page">
        <div className="world-unfit-sky ds-stars" aria-hidden="true" />
        <div className="notice world-unfit-card" role="alert">
          <h1 className="dialog-title world-unfit-title">
            <IconChip aria-hidden="true" /> Battlefront needs WebGPU
          </h1>
          <p className="world-unfit-text">This browser can’t run the game’s engine. {advice(probeBrowser(window).os)}</p>
          <details className="world-unfit-more">
            <summary>What this browser is missing</summary>
            <ul>
              {engine.unavailable.map((why) => (
                <li key={why}>{why}</li>
              ))}
            </ul>
          </details>
          <div className="world-unfit-actions">
            <a className="btn btn-primary" href={`#${out.to}`}>
              {out.label}
            </a>
            <a className="btn btn-ghost" href={`#${other.to}`}>
              {other.label}
            </a>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="world-unfit dark-scope bf-page" aria-busy="true">
      <div className="world-unfit-sky ds-stars" aria-hidden="true" />
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted" role="status">
        {engine.go ? 'Opening Battlefront…' : 'Checking WebGPU…'}
      </p>
    </section>
  );
}
