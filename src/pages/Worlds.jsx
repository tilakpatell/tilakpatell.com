import MyWorlds from '../components/worlds/MyWorlds';
import InstalledPacks from '../components/worlds/InstalledPacks';
import PageHeader from '../components/PageHeader';
import { useDocumentTitle } from '../lib/hooks';

// /worlds: the visitor's worlds, kept on this device. Two lists: the worlds
// they've played (My worlds), then the packs they've installed. Plain: no
// 3D and no runtime, only the store the worlds keep their rows in.
export default function Worlds() {
  useDocumentTitle('Worlds');
  return (
    <div className="relative">
      <PageHeader eyebrow="Saved on this device" title="Worlds" lead="Every world you’ve made, kept in your browser: pick one up where you left it, give it a name, or take it with you as a file." leadClassName="max-w-[60ch]" waypoint={false} />
      {/* (each list is a section of its own, on the pages' rhythm: MyWorlds.jsx, InstalledPacks.jsx) */}
      <div className="shell relative z-10 pb-14 md:pb-20">
        <MyWorlds />
      </div>
      <div className="shell section-last relative z-10">
        <InstalledPacks />
      </div>
    </div>
  );
}
