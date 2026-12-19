import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Rick's portal is the Curve's loading: the cruiser's launch goes straight
// onto /curve under its flume, never by the map, and clears onto the Curve
// drawing, with no card after it. The launch and the cockpit are React over
// a WebGL scene, so their wiring is read from their source, as the Curve's
// skin's test does; the rules they call are tested where they live
// (rules.test.js, cockpit/timeline.test.js, lib/arrival.test.js).
// (with a checkout's line ends as they are on disk, a Windows one's too)
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const launch = read('./Launch.jsx');
const cockpit = read('../cockpit/Cockpit.jsx');
// the body of a callback prop, from its name to the next prop's
const prop = (src, name) => {
  const at = src.indexOf(`${name}={`);
  expect(at).toBeGreaterThan(-1);
  const rest = src.slice(at + name.length + 2);
  const next = rest.search(/\n\s+on[A-Z]\w*=\{|\n\s+\/>/);
  return rest.slice(0, next < 0 ? undefined : next);
};

describe('the cruiser’s launch, through Rick’s portal onto the Curve', () => {
  it('waits in its flume on the Curve drawn, not the map, and on no map ship', () => {
    expect(cockpit).toMatch(/made: \(\) => \(awayOf\(idNow\.current\) \? curveReady\(\) : mapMade\(mapState\(\)\.state\)\)/);
    expect(cockpit).toMatch(/if \(!onMap\.current \|\| awayOf\(idNow\.current\)\) return true;/);
  });

  it('keeps the ship you fly before the launch takes the page on, so the Curve is made with it', () => {
    const cruise = cockpit.slice(cockpit.indexOf('onCruise: (on) => {'));
    expect(cruise.indexOf('seatIn(idNow.current)')).toBeGreaterThan(-1);
    expect(cruise.indexOf('seatIn(idNow.current)')).toBeLessThan(cruise.indexOf('cbs.current.onCruise?.(on, away)'));
  });

  it('says where it goes at every turn, and notes nothing for the map to take it back there later', () => {
    expect(cockpit).toMatch(/noteArrival\(away \? null : \(vehicle\.arrive \?\? null\)\)/);
    expect(cockpit).toContain('cbs.current.onPeak?.(away)');
    expect(cockpit).toContain('onDone: () => cbs.current.onDone?.(awayOf(idNow.current))');
    // (skipped straight out while still boarding: the flash and the end in one go, each told the page)
    expect(cockpit.match(/cbs\.current\.onDone\?\.\(awayOf\(idNow\.current\)\)/g)).toHaveLength(3);
  });

  it('fetches the Curve’s code as you sit down in the cruiser', () => {
    expect(cockpit).toMatch(/const away = boarded && awayOf\(boarded\);\n\s+if \(away\) pageAhead\(away\);/);
  });

  it('never says it’s charting the universe, nor shows the map’s progress, down Rick’s flume', () => {
    expect(cockpit).toMatch(/const charting = cruising && !awayOf\(id\);/);
    expect(cockpit).toContain("{charting ? 'Charting the universe' : launching ? v.going");
    expect(cockpit).toContain("style={charting ? { '--cruise': map.value } : undefined}");
    expect(cockpit).not.toMatch(/\{cruising && <span className="cockpit-go-bar"/);
  });

  it('goes straight to the Curve’s page as its cruise begins, under the cockpit, uncovered so the Curve draws there', () => {
    const cruise = prop(launch, 'onCruise');
    expect(cruise).toMatch(/if \(to\) \{\n\s+if \(on\) goAway\(to, true\);\n\s+return;\n\s+\}/);
    expect(cruise.indexOf('goAway(to, true)')).toBeLessThan(cruise.indexOf("navigate('/universe')"));
    const away = launch.slice(launch.indexOf('const goAway = useCallback('));
    const body = away.slice(0, away.indexOf('[navigate]'));
    expect(body).toContain('setAwayCover(over)');
    expect(body).toContain('if (pathNow() !== to) navigate(to);');
    // (uncovered once the Curve is the page up, not while the page it leaves is: that would draw under the flume)
    expect(body).not.toContain('cover(false)');
    expect(launch).toMatch(/const \{ pathname \} = useLocation\(\);\n\s+useEffect\(\(\) => \{\n\s+if \(away && pathname === away\) cover\(false\);\n\s+\}, \[away, pathname\]\);/);
  });

  it('clears onto the Curve at its flash, never the map, its own card free from there', () => {
    const peak = prop(launch, 'onPeak');
    expect(peak).toMatch(/^\(to = awayNow\.current\) => \{/);
    const branch = peak.slice(peak.indexOf('if (to) {'), peak.indexOf('return;'));
    expect(branch).toContain('goAway(to, false)');
    expect(branch).not.toContain('/universe');
  });

  it('never meets the arrival’s card, the map’s, after it', () => {
    expect(launch).toMatch(/const arriving = stage === 'arrive' \|\| \(stage === 'cockpit' && peaked && cardAfterFlash\(\{ away, map \}\)\);/);
    expect(prop(launch, 'onDone')).toMatch(/\(to = awayNow\.current\) => \(cardAfterFlash\(\{ away: to, map: mapState\(\) \}\) \? setStage\('arrive'\) : finish\(\)\)/);
  });

  it('lets the cover over the Curve go with the launch, whatever ends it', () => {
    const reset = launch.slice(launch.indexOf("if (stage !== 'cockpit') {"));
    expect(reset.slice(0, reset.indexOf('}, [stage]);'))).toContain('setAwayCover(false)');
    expect(launch).toMatch(/\(\) => \(\) => \{\n\s+cover\(false\);\n\s+setAwayCover\(false\);/);
  });
});
