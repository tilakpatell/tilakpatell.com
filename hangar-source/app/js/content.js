// The portfolio's words, as tilakpatell.com's own data files have them. Every home station reads from here;
// nothing in a station file restates a fact about the work. No phone number or email address is kept here.
export const PROFILE = {
  name: 'Tilak Patel', identity: 'Technical Program Manager & Software Engineer',
  lead: 'Computer science student at Northeastern, currently a Technical Infrastructure Program Manager Intern at AWS, building data-center planning tools for generative-AI capacity.',
  focus: 'Technical program management, infrastructure tooling, AI pipelines and systems software.',
  offClock: 'Off the clock: Game Boy emulators, open source and an unreasonable amount of Star Wars.',
  links: [['GitHub', 'https://github.com/tilakpatell'], ['LinkedIn', 'https://www.linkedin.com/in/tilakpatell'], ['tilakpatell.com', 'https://tilakpatell.com']],
};
export const EDUCATION = {
  school: 'Northeastern University', where: 'Boston, MA', degree: 'B.S. Computer Science', gpa: 'GPA 3.6 / 4.0', grad: 'May 2027',
  coursework: ['Grad AI', 'Grad HPC', 'Algorithms', 'Computer Systems', 'Systems Security', 'Robotics', 'Theory of Computation'],
};
export const SKILLS = [
  { label: 'Languages', items: ['Python', 'C/C++', 'Java', 'C#/.NET', 'SQL', 'Assembly (x86)', 'JavaScript'] },
  { label: 'Frameworks', items: ['FastAPI', 'Spring Boot', 'React', 'Node.js', 'PyTorch', 'LangGraph', 'Qt/PySide6'] },
  { label: 'Tools & platforms', items: ['AWS (Redshift, Bedrock)', 'Docker', 'Git', 'Linux', 'GitHub Actions', 'MongoDB', 'Grafana', 'MCP'] },
];
export const FOCUS = [
  { title: 'Infrastructure & capacity', body: 'Planning tools that model server-placement constraints for generative-AI capacity at AWS, and the application-modernization roadmap behind RTX’s move to its Xeta Cloud platform.' },
  { title: 'AI pipelines & agents', body: 'A multi-agent pipeline that queries Redshift over MCP to flag stale capacity data, knowledge-graph extraction from 500+ radar documents with LangGraph, and a Copilot SDK desktop app.' },
  { title: 'Systems & performance', body: 'A Game Boy emulator that passes Blargg’s CPU tests at 60 FPS, a real-time Qt acquisition app that replaced LabVIEW, and low-level C work: shells, file systems, MPI.' },
];
/** Newest first. `when` is the site's own range format. */
export const ROLES = [
  { id: 'aws', org: 'Amazon Web Services', short: 'AWS', title: 'Technical Infrastructure Program Manager Intern', shortTitle: 'Technical Infrastructure PM Intern', where: 'Herndon, VA', when: 'Sep 2026 - Present', field: 'Cloud infrastructure', accent: '#ff9900',
    summary: 'Planning tools and data-quality automation for the teams delivering generative-AI data-center capacity.',
    bullets: ['Developing data center planning tools modeling server placement constraints for generative AI capacity', 'Architecting Python multi-agent pipeline querying Redshift via MCP to flag stale capacity data and notify owners', 'Scoping automation requirements with delivery stakeholders by mapping manual blocker tracking workflows'],
    stack: ['Python', 'Amazon Redshift', 'MCP', 'Multi-agent pipelines'], result: null },
  { id: 'rtx', org: 'RTX Corporation', short: 'RTX', title: 'Application Transformation Intern', shortTitle: 'Application Transformation Intern', where: 'Hartford, CT', when: 'Jun 2026 - Aug 2026', field: 'Aerospace & defense', accent: '#6aa8ff',
    summary: 'Helped shape the application-modernization roadmap and move enterprise workloads onto RTX’s Xeta Cloud platform.',
    bullets: ['Helped design the application modernization value stream and roadmap targeting 2028 enterprise goals', 'Assessed enterprise applications across discovery and execution phases, migrating workloads to cloud and on-prem', 'Collaborated with application teams to plan and execute transitions to RTX’s Xeta Cloud modernization platform'],
    stack: ['Application modernization', 'Cloud migration', 'Xeta Cloud', 'Roadmapping'], result: ['2028', 'enterprise modernization roadmap'] },
  { id: 'bose', org: 'Bose Corporation', short: 'Bose', title: 'Software Engineer Co-op', shortTitle: 'Software Engineer Co-op', where: 'Framingham, MA', when: 'Jan 2026 - Jun 2026', field: 'Consumer audio', accent: '#e6e6e6',
    summary: 'Built the log-analysis platform used to debug device firmware, cutting investigations from hours to minutes.',
    bullets: ['Built full-stack log analysis platform with 60+ REST endpoints, streaming, and session persistence using FastAPI', 'Designed 3-phase processing pipeline with 25+ custom tools, reducing firmware debugging from hours to minutes', 'Shipped cross-platform desktop app (React, Electron, Copilot SDK) integrating Jira, Confluence, and Artifactory'],
    stack: ['Python', 'FastAPI', 'React', 'Electron', 'Copilot SDK', 'Jira', 'Confluence', 'Artifactory'], result: ['60+', 'REST endpoints in the log-analysis platform'] },
  { id: 'pendar', org: 'Pendar Technologies', short: 'Pendar', title: 'Laser Software Engineer Co-op', shortTitle: 'Laser Software Engineer Co-op', where: 'Boston, MA', when: 'Jul 2025 - Dec 2025', field: 'Laser sensing', accent: '#ff5a4a',
    summary: 'Replaced a legacy LabVIEW rig with a real-time Qt/PySide6 acquisition app for laser sensor testing.',
    bullets: ['Built real-time data acquisition app in Qt/PySide6 for laser sensor testing, fully replacing legacy LabVIEW system', 'Implemented automated overnight testing with CSV export, eliminating hours of manual data collection daily'],
    stack: ['Python', 'Qt/PySide6', 'Data acquisition', 'Test automation'], result: ['LabVIEW → Qt', 'legacy test system fully replaced'] },
  { id: 'empowerreg', org: 'Empowerreg AI', short: 'Empowerreg', title: 'AI Engineer Intern (part-time)', shortTitle: 'AI Engineer Intern', where: 'Remote', when: 'Jul 2025 - Dec 2025', field: 'Regulatory AI', accent: '#5fe0d0',
    summary: 'Visualization, observability and an AI assistant for medical-device regulatory analysts.',
    bullets: ['Built interactive visualization tool mapping FDA complaint severity with heatmaps for medical device risk analysis', 'Deployed Grafana and Loki observability stack, unifying real-time log monitoring across 5+ microservices', 'Saved 4+ hours/week per analyst by building AI-powered assistant for regulatory compliance queries'],
    stack: ['Python', 'Grafana', 'Loki', 'LLM assistant', 'Data visualization'], result: ['4+ hrs', 'saved per analyst, every week'] },
  { id: 'src', org: 'SRC, Inc.', short: 'SRC', title: 'Machine Learning Engineer Intern', shortTitle: 'ML Engineer Intern', where: 'Syracuse, NY', when: 'Apr 2025 - Jul 2025', field: 'Defense R&D', accent: '#b98cff',
    summary: 'Turned 500+ radar documents into knowledge graphs with a LangGraph extraction pipeline.',
    bullets: ['Built pipeline extracting knowledge triplets from 500+ radar docs at 90% accuracy using Pydantic and Docling', 'Fed extracted triplets into knowledge graphs via LangGraph, automating analysis and cutting review time by 70%'],
    stack: ['Python', 'LangGraph', 'Pydantic', 'Docling', 'Knowledge graphs'], result: ['90%', 'extraction accuracy across 500+ documents'] },
];
export const PROJECTS = [
  { id: 'gpu', title: 'Research: GPU Checkpoint-Restart', note: 'Prof. Gene Cooperman', stack: ['C', 'MPI', 'NCCL', 'Linux'],
    bullets: ['Profiled MPI checkpoint-restart overhead in MANA using flamegraphs, identifying communication bottlenecks', 'Worked on GPU checkpoint-restart for NCCL collectives, toward fault recovery in multi-GPU training jobs'] },
  { id: 'gameboy', title: 'Game Boy Emulator', stack: ['C++', 'SDL3', 'CMake'], source: 'https://github.com/tilakpatell/gameboy-emulator',
    bullets: ['Developed Game Boy (DMG) emulator passing Blargg’s CPU test suite, implementing all 500+ LR35902 opcodes', 'Implemented scanline-based PPU and memory-mapped I/O via SDL3, running Game Boy ROMs at 60 FPS'] },
  { id: 'devspace', title: 'DevSpace', note: 'HackBeanpot 1st place', stack: ['Java', 'React', 'Spring Boot', 'Docker', 'CUDA', 'WebSockets'], source: 'https://github.com/shreyaanpathak/DevSpace',
    bullets: ['Built collaborative cloud IDE with GPU-accelerated Docker execution (CUDA/C++/Python) on Jetson Nano', 'Implemented real-time multi-user editing with cursor sync and conflict resolution via WebSockets'] },
  { id: 'oss', title: 'Open source: github/awesome-copilot', stack: ['Python', 'Copilot SDK'], source: 'https://github.com/github/awesome-copilot',
    bullets: ['Wrote error-recovery hooks and PyInstaller frozen-build recipes for the Copilot SDK, merged into official repo'] },
];
export const OTHER_PROJECTS = ['Swaminarayan Translator', 'FUSE File System', 'Unix Shell', 'Finance Platform API', 'Smart Summarizer'];
/** The site's six pages: one station each, with its sign line and colour on the ring. */
export const PAGES = [
  { id: 'home', label: 'Home', line: 'Who I am, and what I do', accent: '#ffd27a' },
  { id: 'experience', label: 'Experience', line: 'Six roles, AWS to SRC', accent: '#6aa8ff' },
  { id: 'projects', label: 'Projects', line: 'The Game Boy emulator and more', accent: '#9bbc0f' },
  { id: 'resume', label: 'Résumé', line: 'One page, as a PDF', accent: '#e9e4d6' },
  { id: 'contact', label: 'Contact', line: 'Say hello', accent: '#5fe0d0' },
  { id: 'terminal', label: 'Terminal', line: 'The whole site as a shell', accent: '#3ee6b0' },
];
/** The worlds beyond the home system, as the site labels them. */
export const WORLDS = [
  ['Star Wars', 'A galaxy far, far away', '#ffe81f'], ['Indian classical music', 'Music room', '#ff9933'], ['The Lord of the Rings', 'Middle-earth', '#d9b45a'],
  ['Transformers', 'Cybertron', '#a48cff'], ['Marvel', 'The Citadel at the End of Time', '#ff5a5a'], ['Breaking Bad', 'Albuquerque', '#5fe0d0'],
  ['The Office', 'Scranton', '#e9e4d6'], ['Rick and Morty', 'Dimension C-137', '#97ce4c'], ['Gaming', 'Dot Matrix', '#9bbc0f'], ['Travel', 'Earth', '#5cb8ff'],
  ['Pirates of the Caribbean', 'The Caribbean', '#f2c45a'], ['Invincible', 'Invincible', '#ffd23a'], ['Harry Potter', 'Hogwarts', '#f6c343'],
];
