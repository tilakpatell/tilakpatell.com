// One icon per meaning across the shell (spec 5.1, rule 3). A control that
// means one of these things imports its icon from here, so the universe is
// always the rocket and a download is always the tray, wherever it shows.
// The set is react-icons' Remix line icons, as everywhere else on the site.
export {
  RiRocket2Line as IconUniverse,
  RiLayoutGridLine as IconClassic,
  RiArrowLeftLine as IconBack, // a way back: the view switch in a world
  RiQuestionLine as IconGuide,
  RiCompass3Line as IconTour,
  RiDownloadLine as IconDownload,
  RiVolumeUpLine as IconSound,
  RiCloseLine as IconClose,
  RiArrowRightLine as IconGo,
  RiArrowRightUpLine as IconOut,
  RiFileCopyLine as IconCopy,
  RiCheckLine as IconDone,
  RiCpuLine as IconChip,
  // a docked station's counters (places/StallDialog.jsx): a stall, the exchange's board, the workshop's
  // bench, the job board, the bar; and what you carry to one, the ship's money and its hold
  RiStore2Line as IconStall,
  RiExchangeLine as IconExchange,
  RiToolsLine as IconWorkshop,
  RiFileList3Line as IconJobs,
  RiGobletLine as IconBar,
  RiWallet3Line as IconWallet,
  RiBox3Line as IconHold,
  // the arrow keys and Enter on a key cap: the site's faces carry ↑ and ↓
  // but not ← → or ↵, which a browser fetches from a system font of
  // another size, so four arrows in a row were two faces (guide/KeyCap.jsx)
  RiArrowLeftLine as IconKeyLeft,
  RiArrowUpLine as IconKeyUp,
  RiArrowRightLine as IconKeyRight,
  RiArrowDownLine as IconKeyDown,
  RiCornerDownLeftLine as IconKeyEnter,
} from 'react-icons/ri';
