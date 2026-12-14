// Everything the station says about Tilak's work. Text comes from the resume.
export const PROFILE = {
  name: 'Tilak Patel',
  links: [['GitHub', 'https://github.com/tilakpatell'], ['LinkedIn', 'https://linkedin.com/in/tilakpatell'], ['tilakpatell.com', 'https://tilakpatell.com']],
};

export const STOPS = [
  {
    id: 'hangar', zone: 'hangar', label: 'Hangar', kicker: 'Orbital station TP-01', title: 'Hangar bay 01', accent: '#ffb454',
    stack: ['Python', 'C/C++', 'Java', 'C#/.NET', 'SQL', 'x86 Assembly', 'JavaScript'],
    lines: ['Tilak Patel, B.S. Computer Science at Northeastern University, graduating May 2027.', 'Four project bays open off the promenade behind you. The observation deck at the far end holds the mission log: five roles from 2025 to now.'],
    here: 'An interceptor on pad 01, sunrise over the limb through the bay field.',
    p: [12, 2.2, 17.5], look: [-3, 3.0, -7], via: [[18.5, 1.9, 12.6], [25.5, 1.75, 12]],
  },
  {
    id: 'gpu', zone: 'bayC', label: 'GPU research', kicker: 'Bay C · Research with Prof. Gene Cooperman', title: 'GPU checkpoint-restart', accent: '#3ee6b0',
    stack: ['C', 'MPI', 'NCCL', 'Linux'],
    lines: ['Profiled MPI checkpoint-restart overhead in MANA using flamegraphs, identifying communication bottlenecks.', 'Implementing GPU checkpoint-restart for NCCL collectives, enabling fault recovery in multi-GPU training jobs.'],
    here: 'Six GPU racks train, checkpoint into the vault, lose a node, and restart from the saved state.',
    p: [36, 1.75, 17.9], look: [36, 2.5, 24.5], via: [[36, 1.75, 12]],
  },
  {
    id: 'gameboy', zone: 'bayA', label: 'Game Boy', kicker: 'Bay A · Personal project', title: 'Game Boy emulator', accent: '#9bbc0f',
    stack: ['C++', 'SDL3', 'CMake'],
    lines: ['Developed a Game Boy (DMG) emulator passing Blargg’s CPU test suite, implementing all 500+ LR35902 opcodes.', 'Implemented a scanline-based PPU and memory-mapped I/O via SDL3, running Game Boy ROMs at 60 FPS.'],
    here: 'The handheld runs the CPU tests on its screen. The left panel walks the opcode matrix, the right one draws scanlines.',
    p: [37.4, 1.75, 6.3], look: [36, 2.5, -0.7], via: [[36, 1.75, 12]],
  },
  {
    id: 'devspace', zone: 'bayD', label: 'Devspace', kicker: 'Bay D · HackBeanpot, 1st place', title: 'Devspace', accent: '#6aa8ff',
    stack: ['Java', 'React', 'Spring Boot', 'Docker', 'CUDA', 'WebSockets'],
    lines: ['Built a collaborative cloud IDE with GPU-accelerated Docker execution (CUDA/C++/Python) on a Jetson Nano.', 'Implemented real-time multi-user editing with cursor sync and conflict resolution via WebSockets.'],
    here: 'Three people edit one CUDA file above the Jetson board. The trophy is on the right.',
    p: [58, 1.75, 17.9], look: [58, 2.7, 24.6], via: [[58, 1.75, 12]],
  },
  {
    id: 'oss', zone: 'bayB', label: 'Open source', kicker: 'Bay B · github/awesome-copilot, 29K+ stars', title: 'Open source', accent: '#ffc35a',
    stack: ['Python', 'Copilot SDK'],
    lines: ['Wrote error-recovery hooks and PyInstaller frozen-build recipes for the Copilot SDK, merged into the official repo.'],
    here: 'A feature branch runs up the commit graph and merges into main, under a gold star for the repo.',
    p: [56.8, 1.75, 6.3], look: [58, 2.6, -0.4], via: [[58, 1.75, 12]],
  },
  {
    id: 'deck', zone: 'deck', label: 'Mission log', kicker: 'Observation deck', title: 'Mission log', accent: '#6fd6ff',
    stack: ['2025 to present'],
    lines: ['Five roles in order around the arc, most recent on the right. Pick one to walk over to its station.'],
    here: '', roles: true,
    p: [75.8, 1.9, 10.4], look: [90, 2.4, 6.6], via: [[72.6, 1.75, 12]],
  },
  {
    id: 'ext', zone: 'ext', label: 'Exterior', kicker: 'Outside the hull', title: 'Station exterior', accent: '#c9d4e0',
    stack: ['Hangar', 'Four project bays', 'Observation deck'],
    lines: ['The hull is wrapped around the same rooms you walk through. The hangar field, the two bay windows and the deck glazing open onto the real interior, so what you see through them is what is inside.', 'Drag to orbit the station. Scroll, or push the stick, to move in or out.'],
    here: 'Sunlit side faces the hangar door. Swing round to the dark side to see the windows against the planet.',
    p: [-36, 37, -98], look: [34, 5, 0], via: [],
  },
];

// Deck stations sit on an arc around (87, 12); angle in degrees from +x toward +z.
export const ROLES = [
  {
    id: 'src', org: 'SRC, Inc.', role: 'Machine Learning Engineer Intern', when: 'Apr 2025 to Jul 2025', where: 'Syracuse, NY', ang: 160, accent: '#8cffb0',
    stack: ['Pydantic', 'Docling', 'LangGraph'],
    lines: ['Built a pipeline extracting knowledge triplets from 500+ radar docs at 90% accuracy using Pydantic and Docling.', 'Fed extracted triplets into knowledge graphs via LangGraph, automating analysis and cutting review time by 70%.'],
  },
  {
    id: 'pendar', org: 'Pendar Technologies', role: 'Laser Software Engineer Co-op', when: 'Jul 2025 to Dec 2025', where: 'Boston, MA', ang: 125, accent: '#ff6a55',
    stack: ['Qt/PySide6', 'Python'],
    lines: ['Built a real-time data acquisition app in Qt/PySide6 for laser sensor testing, fully replacing a legacy LabVIEW system.', 'Implemented automated overnight testing with CSV export, eliminating hours of manual data collection daily.'],
  },
  {
    id: 'bose', org: 'Bose Corporation', role: 'Software Engineer Co-op', when: 'Jan 2026 to Jun 2026', where: 'Framingham, MA', ang: 90, accent: '#e8eef5',
    stack: ['FastAPI', 'React', 'Electron', 'Copilot SDK'],
    lines: ['Built a full-stack log analysis platform with 60+ REST endpoints, streaming, and session persistence using FastAPI.', 'Designed a 3-phase processing pipeline with 25+ custom tools, reducing firmware debugging from hours to minutes.', 'Shipped a cross-platform desktop app integrating Jira, Confluence, and Artifactory.'],
  },
  {
    id: 'rtx', org: 'RTX Corporation', role: 'Application Transformation Intern', when: 'Jun 2026 to Aug 2026', where: 'Hartford, CT', ang: 55, accent: '#6aa8ff',
    stack: ['Cloud migration', 'Roadmapping'],
    lines: ['Helped design the application modernization value stream and roadmap targeting 2028 enterprise goals.', 'Assessed enterprise applications across discovery and execution phases, migrating workloads to cloud and on-prem.', 'Collaborated with application teams to plan and execute transitions to RTX’s Xeta Cloud modernization platform.'],
  },
  {
    id: 'aws', org: 'Amazon Web Services', role: 'Technical Infrastructure Program Manager Intern', when: 'Sep 2026 to present', where: 'Herndon, VA', ang: 20, accent: '#ffb454',
    stack: ['Python', 'Redshift', 'MCP', 'Multi-agent'],
    lines: ['Developing data center planning tools modeling server placement constraints for generative AI capacity.', 'Architecting a Python multi-agent pipeline querying Redshift via MCP to flag stale capacity data and notify owners.', 'Scoping automation requirements with delivery stakeholders by mapping manual blocker tracking workflows.'],
  },
];
export const DECK_C = [87, 12], DECK_R = 8.4;
export function rolePos(r) { const a = r.ang * Math.PI / 180; return [DECK_C[0] + Math.cos(a) * DECK_R, DECK_C[1] + Math.sin(a) * DECK_R]; }
