// What the six home stations’ insides say: the owner’s own details, from the
// site’s data (src/data/), so a hall never says other than its page. Each
// exhibit has a panel (what is drawn on it, homeDress.js) and a card (what E
// opens at it, HomeCard.jsx). Pure.
//
//   HALLS: { [station id]: { name, screen, sign, way } }   the hall’s and the screen room’s names, the
//     sign over the bay’s door, the direction over the lobby’s
//   homeCards(id) → the exhibits’ words for that station, by slot (homePlan.js places the slots):
//     { [slot]: { panel: { title, sub, lines, foot }, card: { title, sub, lines, links, image?, alt? } } }
//     (panel null: an exhibit that is a model alone, read by its card; card null: a panel nothing opens)
//     links: [{ label, href, page? }]: page, a route of the site (the card goes there as the screen does);
//     else a file or another site, opened beside the map
//   crtLines() → the server room’s terminal, a session typed out on it (its help, the site’s commands)
//   spotSign(id, slot) → what the prompt names at an exhibit (its card’s title), worked out once a station

import { education, focusAreas, profile, skills } from '../../../data/profile';
import { fmtRange, roleLink, roles } from '../../../data/roles';
import { featuredProjects, otherProjects } from '../../../data/projects';
import { resume } from '../../../data/resume';
import { UNIVERSES } from '../universes';
import { systemOf, yearWords } from '../systems';

export const HALLS = Object.freeze({
  home: { name: 'The atrium', screen: 'The Home screen', way: 'The atrium · the Home screen' },
  experience: { name: 'The hall of roles', screen: 'The Experience screen', way: 'Six roles · the Experience screen' },
  projects: { name: 'The foundry floor', screen: 'The Projects screen', way: 'The workshop · the Projects screen' },
  resume: { name: 'The archive', screen: 'The Résumé screen', way: 'The archive · the Résumé screen' },
  contact: { name: 'The control room', screen: 'The Contact screen', way: 'The control room · the Contact screen' },
  terminal: { name: 'The server hall', screen: 'The Terminal screen', way: 'The server hall · the Terminal screen' },
});

const short = (text, n) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);
const mail = { label: profile.email, href: `mailto:${profile.email}` };
const github = { label: `github.com/${profile.github.handle}`, href: profile.github.url };
const linkedin = { label: `linkedin.com/in/${profile.linkedin.handle}`, href: profile.linkedin.url };
const pdf = { label: 'The résumé as a PDF', href: profile.resume.href };
const grad = (() => {
  const [y, m] = education.graduation.split('-').map(Number);
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
})();

// a role’s plaque and card (the hall of roles: one a case)
function roleWords(r) {
  const when = `${fmtRange(r)} · ${r.location}`;
  return {
    panel: { title: r.company, sub: r.shortTitle ?? r.title, lines: [when, short(r.summary, 120)], foot: r.result ? `${r.result.value} · ${r.result.label}` : r.sector, badge: r.short },
    card: { title: r.company, sub: r.title, lines: [when, r.summary, ...r.bullets.map((b) => `• ${b}`), `Stack: ${r.stack.join(', ')}`], links: [{ label: `${r.short} on the Experience page`, href: roleLink(r.id), page: true }] },
  };
}

// a project’s plaque and card (the workshop: one a case, the Game Boy’s the console)
function projectWords(p) {
  const source = p.links?.find((l) => /source|repository|merged/i.test(l.label));
  return {
    panel: { title: p.title, sub: p.subtitle, lines: [short(p.summary ?? p.subtitle, 130)], foot: p.stack.join(' · '), badge: p.title.split(/\s|\//)[0].slice(0, 8) },
    card: {
      title: p.title,
      sub: p.subtitle,
      lines: [p.summary ?? p.subtitle, ...(p.bullets ?? []).map((b) => `• ${b}`), `Stack: ${p.stack.join(', ')}`].filter(Boolean),
      links: [{ label: 'Its page', href: `/projects/${p.id}`, page: true }, ...(source ? [{ label: source.label, href: source.href }] : [])],
    },
  };
}

function home() {
  const pages = UNIVERSES.filter((u) => u.kind === 'core');
  const worlds = UNIVERSES.filter((u) => u.kind === 'fandom');
  const year = systemOf('home')?.round ? yearWords(systemOf('home').year) : '';
  const skillPanel = (g) => ({ panel: { title: g.label, lines: [g.items.join(' · ')] }, card: { title: g.label, lines: g.items.map((s) => `• ${s}`), links: [{ label: 'The résumé, by skill', href: '/resume', page: true }] } });
  return {
    portrait: {
      panel: { title: profile.name, sub: profile.identity, image: profile.photo.webp, alt: profile.photo.alt },
      card: { title: profile.name, sub: profile.identity, image: profile.photo.webp, alt: profile.photo.alt, lines: [profile.lead, profile.focus, profile.offClock], links: [mail, github, linkedin] },
    },
    about: { panel: { title: 'Now', lines: [profile.lead] }, card: { title: 'Now', lines: [profile.lead, profile.focus], links: [{ label: 'The Home page', href: '/home', page: true }] } },
    clock: { panel: { title: 'Off the clock', lines: [profile.offClock.replace(/^Off the clock:\s*/, '')] }, card: { title: 'Off the clock', lines: [profile.offClock], links: [{ label: 'The Game Boy emulator', href: '/projects/gameboy-emulator', page: true }] } },
    study: {
      panel: { title: education.school, sub: `${education.degree} · ${grad}`, lines: [`${education.location} · GPA ${education.gpa}`], foot: education.coursework.join(' · ') },
      card: { title: education.school, sub: education.degree, lines: [`${education.location}`, `Graduating ${grad}`, `GPA ${education.gpa}`, `Coursework: ${education.coursework.join(', ')}`], links: [] },
    },
    focus: {
      panel: { title: 'What I work on', lines: focusAreas.map((f) => f.title) },
      card: { title: 'What I work on', lines: focusAreas.map((f) => `${f.title}: ${f.body}`), links: [{ label: 'The Experience page', href: '/experience', page: true }] },
    },
    skill0: skillPanel(skills[0]),
    skill1: skillPanel(skills[1]),
    skill2: skillPanel(skills[2]),
    holo: { panel: { title: profile.name, sub: profile.identity }, card: null },
    // ── the concourse’s own (home/home.js): the orrery, the gallery’s worlds, its wings’ signs ──
    orrery: {
      panel: { title: 'The home system', sub: 'The orrery overhead', lines: [`${pages.map((u) => u.label).join(' · ')}: the site’s ${pages.length} pages, ${pages.length} stations on one ring round the sun.`], foot: year ? `Going round as they do on the map, ${year}` : 'Each where it is on the map' },
      card: { title: 'The orrery', sub: 'The home system, as it stands now', lines: [`The ${pages.length} stations round the sun are the site’s ${pages.length} pages: ${pages.map((u) => u.label).join(', ')}.`, `The orrery keeps the map’s own clock: where a station hangs overhead is where it is out there${year ? `, ${year}` : ''}.`], links: [{ label: 'The Home page', href: '/home', page: true }] },
    },
    worlds: {
      panel: { title: 'Out of the windows', sub: `${worlds.length} worlds beyond the home system`, lines: [worlds.map((u) => u.label).join(' · ')] },
      card: { title: 'Out of the windows', sub: `${worlds.length} worlds beyond the home system`, lines: worlds.map((u) => `• ${u.label}`), links: [] },
    },
    toCantina: { panel: { title: 'The cantina', sub: 'Off the clock' }, card: null },
    toGarden: { panel: { title: 'The garden', sub: 'Languages, tools and platforms' }, card: null },
    toGallery: { panel: { title: 'The observation gallery', sub: 'The worlds, out of the windows' }, card: null },
  };
}

function experience() {
  // (oldest by the lobby, the newest by the screen: walked as they were done)
  const out = {};
  [...roles].reverse().forEach((r, i) => (out[`role${i}`] = roleWords(r)));
  out.timeline = { panel: { title: 'Timeline', lines: [...roles].reverse().map((r) => `${r.start.slice(0, 4)} · ${r.short}`) }, card: null };
  // (the rotunda: the timeline whole, and each role’s mark on its walls; the instrument room: each role’s tools)
  const line = [...roles].reverse();
  out.rotunda = {
    panel: { title: 'The timeline', sub: `${line[0].start.slice(0, 4)} to ${line.at(-1).start.slice(0, 4)}` },
    card: { title: 'The timeline', sub: `${line.length} roles, oldest first`, lines: line.map((r) => `${fmtRange(r)} · ${r.company} · ${r.shortTitle ?? r.title}`), links: [{ label: 'The Experience page', href: '/experience', page: true }] },
  };
  line.forEach((r, i) => {
    out[`mark${i}`] = { panel: r.result ? { title: r.result.value, sub: r.result.label, foot: `${r.company} · ${fmtRange(r)}` } : { title: r.short, sub: r.shortTitle ?? r.title, foot: `${r.company} · ${fmtRange(r)}` }, card: null };
    out[`tools${i}`] = {
      panel: { title: r.short, sub: r.sector, lines: [r.stack.join(' · ')], foot: fmtRange(r) },
      card: { title: `${r.company}: the tools`, sub: r.shortTitle ?? r.title, lines: r.stack.map((t) => `• ${t}`), links: [{ label: `${r.short} on the Experience page`, href: roleLink(r.id), page: true }] },
    };
  });
  return out;
}

function projects() {
  const out = {};
  const [lead, ...rest] = featuredProjects;
  out.console = projectWords(lead);
  rest.forEach((p, i) => (out[`project${i}`] = projectWords(p)));
  out.bench = {
    panel: { title: 'On the bench', lines: otherProjects.map((p) => p.title) },
    card: { title: 'On the bench', sub: 'Coursework, earlier builds and past research', lines: otherProjects.map((p) => `• ${p.title}: ${p.subtitle}`), links: [{ label: 'The Projects page', href: '/projects', page: true }] },
  };
  // (the foundry’s own, home/projects.js: a bench each for the rest, the range, the arcade’s way on, the fabricator)
  otherProjects.forEach((p, i) => (out[`other${i}`] = projectWords(p)));
  out.range = {
    panel: { title: 'The test range', sub: lead.title, lines: lead.bullets, foot: lead.stack.join(' · ') },
    card: { title: 'The test range', sub: lead.subtitle, lines: [lead.summary, ...lead.bullets.map((b) => `• ${b}`)], links: [{ label: 'Its page', href: `/projects/${lead.id}`, page: true }] },
  };
  if (lead.world)
    out.world = {
      panel: { title: lead.world.label, sub: lead.title, lines: [lead.subtitle] },
      card: { title: lead.world.label, sub: lead.title, lines: [lead.summary], links: [{ label: lead.world.label, href: lead.world.to, page: true }, { label: 'Its page', href: `/projects/${lead.id}`, page: true }] },
    };
  const all = [...featuredProjects, ...otherProjects];
  const stack = [...new Set(all.flatMap((p) => p.stack))];
  out.fab = {
    panel: { title: 'The fabricator', sub: `What ${all.length} projects are made of`, lines: [stack.join(' · ')] },
    card: { title: 'The fabricator', sub: `What ${all.length} projects are made of`, lines: all.map((p) => `• ${p.title}: ${p.stack.join(', ')}`), links: [{ label: 'The Projects page', href: '/projects', page: true }] },
  };
  return out;
}

function resumeHall() {
  return {
    lectern: { panel: { title: resume.name, sub: 'The résumé, one page' }, card: { title: 'The résumé', sub: 'One page, as a PDF', lines: [`${resume.experience.length} roles · ${resume.projects.length} projects · ${education.school}`], links: [pdf, { label: 'The interactive résumé', href: '/resume', page: true }] } },
    roles: {
      panel: { title: 'Experience', lines: resume.experience.map((e) => `${e.title} · ${e.when}`) },
      card: { title: 'Experience', lines: resume.experience.map((e) => `${e.title}, ${e.subtitle} · ${e.when}`), links: [{ label: 'The Experience page', href: '/experience', page: true }] },
    },
    work: {
      panel: { title: 'Projects', lines: resume.projects.map((p) => (p.note ? `${p.title} · ${p.note}` : p.title)) },
      card: { title: 'Projects', lines: resume.projects.map((p) => `${p.title}${p.note ? ` (${p.note})` : ''}: ${p.stackLine}`), links: [{ label: 'The Projects page', href: '/projects', page: true }] },
    },
    school: { panel: { title: 'Education', sub: education.school, lines: [`${education.degree} · ${grad}`, `GPA ${education.gpa}`] }, card: { title: 'Education', sub: education.school, lines: [education.degree, `Graduating ${grad}`, `GPA ${education.gpa}`, `Coursework: ${education.coursework.join(', ')}`], links: [] } },
    skills: { panel: { title: 'Skills', lines: skills.map((g) => `${g.label}: ${g.items.slice(0, 4).join(', ')}…`) }, card: { title: 'Skills', lines: skills.map((g) => `${g.label}: ${g.items.join(', ')}`), links: [{ label: 'The résumé, by skill', href: '/resume', page: true }] } },
    // (the archive’s own: the globe, the archivist’s desk, the vault’s case and its catalogue, the press)
    globe: { panel: null, card: { title: 'The celestial globe', sub: 'Where the work was done', lines: resume.experience.map((e) => `${e.title} · ${e.where}`), links: [{ label: 'The Experience page', href: '/experience', page: true }] } },
    enquiry: {
      panel: null,
      card: { title: 'The archivist’s desk', sub: 'What the archive holds', lines: [`${resume.experience.length} roles, ${resume.projects.length} projects and ${skills.reduce((n, g) => n + g.items.length, 0)} skills, on one page.`, 'The four sections stand in frames along the reading room.', 'Up the stairs: the stacks and the vault to the west, the print room to the east.'], links: [{ label: 'The interactive résumé', href: '/resume', page: true }] },
    },
    vault: { panel: null, card: { title: 'The résumé, under glass', sub: resume.name, lines: [`${resume.experience.length} roles · ${resume.projects.length} projects · ${education.school}`, ...resume.contact.map((c) => c.label)], links: [pdf, { label: 'The interactive résumé', href: '/resume', page: true }] } },
    catalogue: { panel: null, card: { title: 'The catalogue', sub: 'The résumé, by skill', lines: skills.map((g) => `${g.label}: ${g.items.length} entries`), links: [{ label: 'The résumé, by skill', href: '/resume', page: true }] } },
    press: { panel: null, card: { title: 'The press', sub: 'One page, as a PDF', lines: ['Set from the same data as the rest of the site, so the page and the site never drift apart.'], links: [pdf] } },
  };
}

function contact() {
  const worlds = UNIVERSES.filter((u) => u.kind === 'fandom');
  const channel = (title, link, line) => ({ panel: { title, sub: link.label, lines: [line] }, card: { title, sub: link.label, lines: [line], links: [link] } });
  return {
    console: { panel: { title: 'Say hello', lines: ['Open to roles, projects and a chat'] }, card: { title: 'Say hello', sub: profile.identity, lines: ['The quickest way is email. The Contact page has a form too.'], links: [mail, { label: 'The Contact page', href: '/contact', page: true }] } },
    email: channel('Email', mail, 'Read every day'),
    github: channel('GitHub', github, 'The code behind this site and more'),
    linkedin: channel('LinkedIn', linkedin, 'Roles, posts and people'),
    site: channel('This site', { label: 'tilakpatell.com', href: '/home', page: true }, 'You are in it'),
    // (the embassy and the post office: the same three channels, said where each room uses them)
    array: { panel: { title: 'The array', sub: 'One dish, three channels' }, card: { title: 'The array', sub: 'One dish, three channels', lines: ['Email, GitHub and LinkedIn all reach the same person.', 'The quickest way is email.'], links: [mail, github, linkedin] } },
    post: { panel: { title: 'The post room', lines: ['Word goes out by tube: email, GitHub or LinkedIn'] }, card: { title: 'The post room', sub: 'A tube a channel', lines: ['Pick a channel and your word is on its way.'], links: [mail, github, linkedin] } },
    lounge: { panel: { title: 'Always open', lines: ['Open to roles, projects and a chat'] }, card: { title: 'The envoys’ lounge', sub: 'Always open', lines: ['Open to roles, projects and a chat.', 'Email is read every day.'], links: [mail, { label: 'The Contact page', href: '/contact', page: true }] } },
    listen: {
      panel: { title: 'The listening post', lines: [`A scope a world: ${worlds.length} signals`] },
      card: { title: 'The listening post', sub: `${worlds.length} worlds on the map`, lines: worlds.map((w) => `• ${w.label}: ${w.world}`), links: [] },
    },
    view: { panel: { title: 'The observation deck', lines: ['The dish, the sun and the worlds beyond'] }, card: { title: 'The observation deck', sub: profile.identity, lines: ['The dish out of the east glass carries every channel on this station.'], links: [mail, { label: 'The Contact page', href: '/contact', page: true }] } },
    rowsign: { panel: { title: 'Embassy row', sub: 'A booth a world' }, card: null },
    ...Object.fromEntries(
      worlds.map((w) => [
        `embassy-${w.id}`,
        { panel: { title: w.label, sub: w.world }, card: { title: w.label, sub: `Embassy row · ${w.world}`, lines: ['Its booth on embassy row. Its mail goes by the tube over the counter.'], links: [{ label: w.world, href: w.to, page: true }] } },
      ]),
    ),
  };
}

export function crtLines() {
  return [
    `${profile.github.handle}@tilakpatell.com:~$ whoami`,
    `${profile.name}: ${profile.identity}`,
    `${profile.github.handle}@tilakpatell.com:~$ ls`,
    'about  experience  projects  skills  education  contact  resume  universe',
    `${profile.github.handle}@tilakpatell.com:~$ experience`,
    ...roles.map((r) => `  ${r.short.padEnd(8)} ${r.shortTitle ?? r.title}`),
    `${profile.github.handle}@tilakpatell.com:~$ open gameboy`,
    'opening Game Boy Emulator …',
    `${profile.github.handle}@tilakpatell.com:~$ help`,
    '  about · experience · projects · skills · education',
    '  contact · resume · places · universe · fly <place>',
    `${profile.github.handle}@tilakpatell.com:~$ _`,
  ];
}

function terminal() {
  return {
    crt: { panel: { title: 'tty1', lines: crtLines() }, card: { title: 'The whole site as a shell', sub: 'Type help on the Terminal page', lines: crtLines().slice(0, 6), links: [{ label: 'The Terminal page', href: '/terminal', page: true }] } },
    help: { panel: { title: '~$ help', lines: ['about        who I am', 'experience   roles, newest first', 'projects     projects and research', 'skills       languages, tools', 'contact      email, GitHub, LinkedIn', 'fly <place>  the universe map there'] }, card: { title: '~$ help', sub: 'The Terminal page’s commands', lines: ['about, experience, projects, open <project>, skills, education, contact, resume, places, universe, fly <place>, github, achievements, clear', 'Also: whoami, date, ls, cat, echo, history, neofetch'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] } },
    fetch: {
      panel: { title: '~$ neofetch', lines: [`${profile.name}`, `role: ${profile.identity}`, `school: ${education.school}`, `shell: tilakpatell.com`, `focus: ${focusAreas.map((f) => f.id).join(', ')}`] },
      card: { title: '~$ neofetch', sub: profile.name, lines: [profile.identity, `${education.degree}, ${education.school}`, profile.focus], links: [{ label: 'The Home page', href: '/home', page: true }] },
    },
    // (the core’s wings: what each says is the site’s own way of being built, and counts read from its data)
    cold: {
      panel: { title: 'Cold aisle', lines: ['intake   18 °C', 'rows     face to face', 'screen   straight on'] },
      card: { title: 'The cold aisles', sub: 'Where the racks breathe in', lines: ['The racks stand face to face across a cold aisle and back to back across a hot one, as a real hall’s do.', 'The middle aisle is cold and clear: the Terminal screen is straight down it.'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] },
    },
    hot: {
      panel: { title: 'Hot aisle', lines: ['exhaust  34 °C', 'rows     back to back', 'drawn    to the plant, east'] },
      card: { title: 'The hot aisles', sub: 'Shut in under a roof of their own', lines: ['What the racks breathe out is shut in between their backs and drawn off to the cooling plant, east of the hall.', 'The core chamber is west, the operator’s den north-east.'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] },
    },
    core: {
      panel: { title: 'The data core', sub: 'Every page reads from here' },
      card: { title: 'The data core', sub: 'Where every page reads from', lines: ['Every fact on this site lives once, as data: the profile, the roles, the projects, the résumé.', 'The pages and these stations read the same files, so one never says other than another.'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] },
    },
    well: {
      panel: { title: '~$ ls /core', lines: [`roles       ${roles.length}`, `projects    ${featuredProjects.length + otherProjects.length}`, `skills      ${skills.reduce((n, g) => n + g.items.length, 0)}`, `focus       ${focusAreas.length}`, 'profile     1'] },
      card: { title: 'What the core holds', sub: 'Counted from the site’s data as you read this', lines: [`${roles.length} roles`, `${featuredProjects.length + otherProjects.length} projects, ${featuredProjects.length} of them featured`, `${skills.reduce((n, g) => n + g.items.length, 0)} skills in ${skills.length} groups`, `${focusAreas.length} focus areas`], links: [{ label: 'The Experience page', href: '/experience', page: true }, { label: 'The Projects page', href: '/projects', page: true }, { label: 'The résumé, by skill', href: '/resume', page: true }] },
    },
    cooling: {
      panel: { title: '~$ sensors', lines: ['loop A   6.0 °C   ok', 'loop B   6.4 °C   ok', 'fans     6 / 6', 'load     static'] },
      card: { title: 'The cooling plant', sub: 'Six chillers for a site with nothing to cool', lines: ['This site is static: built once and served as files, with no server of its own running hot.', 'The plant is here because a mainframe should have one.'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] },
    },
    rack: { panel: { title: 'Rack 07', lines: ['uptime 99.98%'] }, card: { title: 'The racks', sub: 'What the shell runs on, in a manner of speaking', lines: ['This site is static: built once, served from the edge.', 'The shell is the site’s own pages, as commands.'], links: [{ label: 'The Terminal page', href: '/terminal', page: true }] } },
  };
}

const BY = { home, experience, projects, resume: resumeHall, contact, terminal };

// the lobby’s directory, every station’s (homePlan.js hangs it): the site’s pages, each a step away
function directory() {
  const pages = UNIVERSES.filter((u) => u.kind === 'core');
  return {
    panel: { title: 'Directory', sub: 'Every page of the site, a step away', lines: pages.map((u) => `${u.label} · ${u.sign[1]}`) },
    card: { title: 'Directory', sub: 'Every page of the site, a step away', lines: pages.map((u) => `${u.label}: ${u.sign[1]}`), links: pages.map((u) => ({ label: `The ${u.label} page`, href: u.to, page: true })) },
  };
}

export function homeCards(id) {
  return BY[id] ? { directory: directory(), ...BY[id]() } : {};
}

const signs = new Map(); // station → { slot: title }
export function spotSign(id, slot) {
  if (!signs.has(id)) signs.set(id, Object.fromEntries(Object.entries(homeCards(id)).map(([k, v]) => [k, v.card?.title ?? v.panel?.title ?? ''])));
  return signs.get(id)[slot] ?? '';
}

// the screen room’s card: what the page is (its station’s sign), and the way in
export function screenCard(u) {
  return { title: u.sign[0], sub: u.sign[1], lines: [], links: [{ label: `The ${u.label} page`, href: u.to, page: true }] };
}
