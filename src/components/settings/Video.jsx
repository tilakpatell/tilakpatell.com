import { useId } from 'react';
import { CONTROLS, write } from '../../lib/video.js';
import { ceilingOf, useVideo } from './useVideo.js';
import { LEVEL, groupsOf, optionsFor } from './video.js';
import { Row, Segmented, Slider } from './parts.jsx';

// The picture's controls under the quality presets (lane V1 of the Frostbite
// gaps design): every one a knob the engine has (lib/video.js names the
// reader), grouped as a game's video menu is. A control turned marks the
// picture Custom beside the Quality row (Settings.jsx reads `custom`); a
// value this device cannot afford is greyed with the reason; a control that
// is not live says the world is built once and takes the panel's reload.
// `nested` draws the groups under one section's heading (the sheet's "The
// universe's picture"); without it each group is a section of its own, a
// column of the universe menu's tab.

export default function Video({ onNeedsReload = null, nested = false }) {
  const { values, held } = useVideo();
  const ceiling = ceilingOf();
  const hintId = useId();
  const change = (control, value) => {
    write({ [control.id]: value });
    if (!control.live) onNeedsReload?.(control);
  };
  const Group = nested ? 'div' : 'section';
  const Head = nested ? 'h4' : 'h3';
  return (
    <>
      {groupsOf(CONTROLS.filter((c) => !c.shown || c.shown())).map(({ group, controls }) => {
        const heading = `settings-video-${group.toLowerCase().replaceAll(' ', '-')}`;
        return (
          <Group key={group} className={nested ? 'settings-group' : undefined} role={nested ? 'group' : undefined} aria-labelledby={heading}>
            <Head id={heading} tabIndex={-1}>{group}</Head>
            {controls.map((c) => {
              const heldAt = held[c.id];
              const hint = heldAt !== undefined ? `${c.hint} Held at ${LEVEL[ceiling] ?? ceiling}’s value: this device cannot draw more.` : c.live ? c.hint : `${c.hint} A change here takes a reload of the world.`;
              return (
                <Row key={c.id} title={c.label} hint={hint} id={`${hintId}-${c.id}`}>
                  {c.kind === 'choice' ? (
                    <Segmented label={c.label} value={values[c.id]} options={optionsFor(c, ceiling)} onChange={(v) => change(c, v)} describedBy={`${hintId}-${c.id}`} />
                  ) : (
                    <Slider label={c.label} value={values[c.id]} min={c.values.min} max={c.values.max} step={c.values.step} show={c.values.show} onChange={(v) => change(c, v)} describedBy={`${hintId}-${c.id}`} />
                  )}
                </Row>
              );
            })}
          </Group>
        );
      })}
    </>
  );
}
