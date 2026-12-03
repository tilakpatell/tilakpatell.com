import { CONTACT_ACTIONS } from './shared';

// The hiring tour (`recruiter`): the work, in about two minutes. What I'm
// looking for, the roles, the projects, the résumé and one line on the
// engineering under the site, every stop on a light route, one or two to a
// page; chapter 1 is the shell (shared.js's SHELL_STOPS), these are 2 to 7.
// It was five minutes and twenty-odd stops; what it left out is in the
// guide's checklist (docs/decisions/2026-12-03-the-tours-are-two-to-four-minutes.md).

export const RECRUITER = [
  {
    id: 'home',
    title: 'Home',
    path: '/home',
    stops: [
      {
        id: 'home-open',
        at: 'home-open',
        title: 'What I’m looking for',
        text: 'Technical program manager and software engineer roles, from May 2027. Everything after this is the evidence.',
      },
    ],
  },
  {
    id: 'experience',
    title: 'Experience',
    path: '/experience',
    stops: [
      {
        id: 'experience-roles',
        at: 'experience-roles',
        wait: true, // the title fades in
        title: 'Six roles, AWS first',
        text: 'Every role, newest first, each with a diagram drawn from the work, and the site in its company’s colours as you scroll.',
        todo: 'experience',
      },
      {
        id: 'experience-track',
        at: 'experience-track',
        title: 'Program management or engineering',
        text: 'Hiring for one or the other? This dims the roles on the other track, and the address keeps it, so the link opens that way.',
      },
    ],
  },
  {
    id: 'projects',
    title: 'Projects',
    path: '/projects',
    stops: [
      {
        id: 'projects-featured',
        at: 'projects-featured',
        wait: true, // the card's title fades in as it scrolls into view
        title: 'Four, each with a live demo',
        text: 'A Game Boy emulator in C++ that passes all eleven of Blargg’s CPU tests, a translator, a cloud IDE and a merged Copilot pull request.',
        actions: [{ label: 'Boot the Game Boy emulator', to: '/projects/gameboy-emulator' }],
        todo: 'gameboy-emulator',
      },
    ],
  },
  {
    id: 'resume',
    title: 'The résumé',
    path: '/resume',
    stops: [
      {
        id: 'resume-skills',
        at: 'resume-skills',
        title: 'Filter it by skill',
        text: 'Click a skill, Python or MCP say, and every line that uses it lights up. The address keeps the pick, so you can send it.',
        todo: 'resume',
      },
    ],
  },
  {
    id: 'hood',
    title: 'Under the hood',
    path: '/changes',
    stops: [
      {
        id: 'hood-log',
        at: 'changes-log',
        title: 'A site that improves itself',
        text: 'React and Three.js on a static host, its rules under test. A scheduled Claude session makes one checked change at a time and writes it in this ship’s log.',
        todo: 'changes',
      },
    ],
  },
  {
    id: 'recruiter-end',
    title: 'That’s the tour',
    path: null,
    stops: [
      {
        id: 'recruiter-end',
        title: 'That’s the work',
        text: 'Thanks for looking. The PDF, my email and LinkedIn are here; the guide’s “The site” tab has this tour again, and the player’s.',
        actions: [...CONTACT_ACTIONS, { label: 'Take the player’s tour', tour: 'player' }],
      },
    ],
  },
];
