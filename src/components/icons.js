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
} from 'react-icons/ri';
