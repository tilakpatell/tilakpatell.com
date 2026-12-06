import { useCallback, useEffect, useState } from 'react';
import { WORLDS } from './worlds';
import InstalledList from './InstalledList';
import { sizeText } from './usePack';
import { handheld } from '../../lib/handheld';
import { installer } from '../../runtime/install';

// /worlds' second list, the installs: what's installed (each world's pack in the
// Cache API, src/runtime/install.js), how big, Remove; the rest to install
// before going in; and how much room the browser gives the site.

export default function InstalledPacks({ inst = installer() }) {
  const phone = handheld();
  const [rows, setRows] = useState(null);
  const [room, setRoom] = useState(null);
  const [jobs, setJobs] = useState({}); // to → { busy, progress, error }

  const look = useCallback(async () => {
    if (!inst?.supported) return setRows([]);
    const have = await inst.list({ localOnly: phone });
    if (phone) {
      setRows(have.map((row) => ({ ...row, label: WORLDS.find((w) => w.to === row.to)?.label ?? row.to, installed: true })));
      return;
    }
    const all = await Promise.all(WORLDS.map(async (w) => ({ w, p: await inst.pack(w.to) })));
    const next = all
      .filter(({ p }) => p)
      .map(({ w, p }) => {
        const mine = have.find((h) => h.to === w.to && h.current) ?? have.find((h) => h.to === w.to);
        return { to: w.to, label: w.label, bytes: mine?.current ? mine.bytes : p.bytes, installed: Boolean(mine), current: Boolean(mine?.current) };
      });
    setRows(next);
    setRoom(await inst.estimate());
  }, [inst, phone]);

  useEffect(() => {
    look().catch(() => setRows([]));
    const again = () => look().catch(() => {});
    window.addEventListener('tp:packs', again);
    return () => window.removeEventListener('tp:packs', again);
  }, [look]);

  const job = (to, patch) => setJobs((j) => ({ ...j, [to]: { ...j[to], ...patch } }));
  const install = (to) => {
    job(to, { busy: true, error: null, progress: null });
    inst
      .install(to, { onProgress: (progress) => job(to, { progress }) })
      .then(() => job(to, { busy: false }))
      .catch((e) => job(to, { busy: false, error: e?.message ?? 'The install stopped.' }))
      .finally(() => look().catch(() => {}));
  };
  const remove = (to, slug) => inst.uninstall(to, { slug }).then(() => look().catch(() => {}));

  if (phone && !rows?.length) return null;
  return (
    <section className="mt-16" aria-labelledby="packs-title">
      <h2 id="packs-title" className="title">
        Installed worlds
      </h2>
      <p className="mt-3 max-w-[var(--measure)] text-muted">{phone ? 'Remove a saved pack to free space on this phone.' : 'Install a world and it’s fetched whole, once, with a bar; after that it opens from this device without waiting for the network. Remove it to give the room back.'}</p>
      {room?.quota > 0 && (
        <p className="mt-2 text-sm text-muted">
          The site uses {sizeText(room.used)} of the {sizeText(room.quota)} this browser gives it.
        </p>
      )}
      <div className="mt-6">
        {rows == null ? (
          <p className="text-muted">Looking…</p>
        ) : !inst?.supported || !rows.length ? (
          <p className="max-w-[var(--measure)] text-muted">Nothing to install here: this browser has no room for it, or this build came without the worlds’ packs.</p>
        ) : (
          <InstalledList rows={rows.map((r) => ({ ...r, ...jobs[r.to] }))} onInstall={phone ? null : install} onRemove={remove} />
        )}
      </div>
    </section>
  );
}
