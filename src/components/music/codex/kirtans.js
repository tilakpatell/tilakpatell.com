// The kirtan codex, as data: kirtans of the Nand Santo, the sant-poets of
// Bhagwan Swaminarayan's own time, with where each can be read and heard.
// Nothing here draws or sounds (./Codex.jsx does); tested in kirtans.test.js.
//
// Every row is that kirtan's own record in the Anirdesh Kirtan Muktavali
// (anirdesh.com, kept by Pritesh Patel, from the BAPS Kirtan Muktavali), read
// on 3 December 2026: its number there, its first line in Gujarati and in
// Anirdesh's transliteration, its poet, the section it is filed under, and
// the raga where Anirdesh states one (it does for about one kirtan in
// twenty, and never gives a taal). Only that much is kept here. The words,
// the translations and the recordings stay on the sites that hold them, and
// the codex points to them.
//
//   [number, poet, first line (Gujarati), first line (Latin), section,
//    ragas (this site's ids, ../ragas.js), what Anirdesh has to hear]

// ── The poets ──────────────────────────────────────────────────────────────
// `years` and the note are from the pages named in `sources`, in this site's
// words; what they disagree on (Premanand Swami's birthplace) or don't give
// (a life for the last three) is left out rather than guessed. `listed` is
// how many kirtans Anirdesh has under the name.
const WIKI = 'https://en.wikipedia.org/wiki/';
const BHUJ = 'https://www.swaminarayan.faith/articles/nand-santos/';
export const POETS = {
  premanand: {
    name: 'Premanand Swami',
    years: '1784–1854',
    listed: 689,
    note: 'Swaminarayan called him Premsakhi. Left as an infant and brought up by a Muslim family, he trained as a musician before he became a sadhu, and more than four thousand kirtans in Gujarati, Hindi and Vraj are credited to him. His Chesta pads are sung in Swaminarayan mandirs every night.',
    sources: [`${WIKI}Premanand_Swami`, `${BHUJ}premanand-swami`],
  },
  brahmanand: {
    name: 'Brahmanand Swami',
    years: '1772–1832',
    listed: 269,
    note: 'Born Ladudan, a Gadhvi from Khan near Mount Abu, schooled in Dingal verse and a poet at court before he met Swaminarayan. One of the eight poets, the ashta kavi, he also oversaw the building of the mandirs at Muli, Vadtal and Junagadh.',
    sources: [`${WIKI}Brahmanand_Swami`, `${BHUJ}brahmanand-swami`],
  },
  muktanand: {
    name: 'Muktanand Swami',
    years: '1758–1830',
    listed: 173,
    note: 'Born Mukunddas at Amrapur. The senior disciple of Ramanand Swami, older than Swaminarayan and known as the mother of the Satsang. A singer, a player and a dancer, he wrote the arti “Jay Sadguru Swami” sung in every Swaminarayan mandir, and was one of the compilers of the Vachanamrut.',
    sources: [`${WIKI}Muktanand_Swami`, `${BHUJ}muktanand-swami`],
  },
  nishkulanand: {
    name: 'Nishkulanand Swami',
    years: '1766–1848',
    listed: 172,
    note: 'Born Lalji, a carpenter’s son from Shekhpat near Jamnagar. The poet of vairagya, of letting the world go: the Bhaktachintamani and twenty-two other works are his, the Chosath Padi among them. He kept his craft too, and carved the twelve-doored hindolo at Vadtal.',
    sources: [`${WIKI}Nishkulanand_Swami`, `${BHUJ}nishkulanand-swami`],
  },
  devanand: {
    name: 'Devanand Swami',
    years: '1803–1854',
    listed: 64,
    note: 'Born Devidan at Balol in the Bhal. Brahmanand Swami taught him poetry and music, and he followed him as mahant at Muli. He was known for his sitar, and the poet Dalpatram was his pupil.',
    sources: [`${WIKI}Devanand_Swami`, `${BHUJ}devanand-swami`],
  },
  bhumanand: {
    name: 'Bhumanand Swami',
    years: 'about 1796–1868',
    listed: 10,
    note: 'Born Rupji at Keshiya near Jamnagar (Samvat 1852 to 1924). The thal “Jamo thal jivan” is his, written after a fast of four days, and so is “Sarve sakhi jivan jovane chalo re”, on first seeing Swaminarayan at Gadhada.',
    sources: [`${BHUJ}bhumanand-swami`],
  },
  krushnanand: { name: 'Krushnanand Swami', years: null, listed: 25, note: 'One of the Nand Santo. Among his kirtans is one in Kutchi, “Munja meram Sahajanandji”.', sources: [] },
  manjukeshanand: { name: 'Manjukeshanand Swami', years: null, listed: 8, note: 'One of the Nand Santo.', sources: [] },
  dayanand: { name: 'Dayanand Swami', years: null, listed: 5, note: 'One of the Nand Santo. His thal of khichdi is sung in Raga Desh.', sources: [] },
};
export const POET_IDS = Object.keys(POETS);

// ── The kirtans ────────────────────────────────────────────────────────────
const ROWS = [
  ['1-170', 'premanand', 'પ્રથમ શ્રીહરિને રે (પદ - ૧)', 'Pratham Shrī Harine re (pad - 1)', 'Leela Chintamani', '', ''],
  ['1-180', 'premanand', 'ઓરા આવો શ્યામ સનેહી', 'Orā āvo Shyām sanehī', 'Leela Chintamani', '', ''],
  ['1-185', 'premanand', 'વંદું સહજાનંદ રસરૂપ', 'Vandu Sahajānand rasrūp', 'Dhyan Chintamani', '', ''],
  ['1-28', 'premanand', 'વંદું સહજાનંદ ચરન રજ', 'Vandu Sahajānand charan raj', 'Prarthana', '', 'audio'],
  ['1-1', 'premanand', 'માધોજી મેરે તુમ હી એક', 'Mādhojī mere tum hī ek', 'Prarthana', 'bhairavi', ''],
  ['1-5', 'premanand', 'હો રસિયા મૈં તો શરન તિહારી', 'Ho rasiyā me to sharan tihārī', 'Prarthana', 'ahirbhairav', 'audio'],
  ['1-9', 'premanand', 'ઔર ન ઠોર તુમ બિના મોરે', 'Aur na ṭhor tum binā more', 'Prarthana', 'yaman kedar puriyadhanashri', ''],
  ['1-12', 'premanand', 'મૈં તો તેરે બિરુદ ભરોસે બહુનામી', 'Mai to tere birud bharose bahunāmī', 'Prarthana', 'gurjaritodi', 'audio'],
  ['1-14', 'premanand', 'બિસર ન જાજો મેરે મીત', 'Bisar na jājo mere mīt', 'Prarthana', 'bihag', 'audio'],
  ['1-73', 'premanand', 'મંગળમૂળ મહારાજનાં ચરણ છે', 'Mangaḷmūḷ Mahārājnā charaṇ chhe', 'Prabhatiya', 'kedar', ''],
  ['1-215', 'premanand', 'ઝૂલનકે દિન આયે હિંડોરે', 'Jhūlanke din āye hinḍore', 'Utsavna Pad', 'kalavati', ''],
  ['1-278', 'premanand', 'રૂડા લાગો છો રાજેન્દ્ર મંદિર મારે આવતા રે', 'Rūḍā lāgo chho Rājendra mandir māre āvatā re', 'Murtina Pad', 'desh', ''],
  ['1-345', 'premanand', 'તેરી સાંવરી સૂરત છટાદાર', 'Terī sāvarī sūrat chhaṭādār', 'Murtina Pad', 'darbari', ''],
  ['1-640', 'premanand', 'હમ તો એક સહજાનંદ ગાવે', 'Ham to ek Sahajānand gāve', 'Prapti ne Mahimana Pad', 'bhairavi', 'video'],
  ['1-676', 'premanand', 'જય જય જય ઘનશ્યામ તુમારી', 'Jay jay jay Ghanshyām tumārī', 'Prapti ne Mahimana Pad', 'bhimpalasi', 'video'],
  ['1-678', 'premanand', 'ધર્મકુંવર મહા બાંકો દેખ્યો', 'Dharmakuvar mahā bānko dekhyo', 'Prapti ne Mahimana Pad', 'desh', 'video'],
  ['1-104', 'premanand', 'શોભાસાગર શ્યામ તમારી મૂરતિ પ્યારી રે', 'Shobhāsāgar Shyām tamārī mūrti pyārī re', 'Prabhatiya', '', ''],
  ['1-272', 'premanand', 'બોલ્યા શ્રી હરિ રે સાંભળો નરનારી હરિજન', 'Bolyā Shrī Hari re sāmbhaḷo narnārī harijan', 'Murtina Pad', '', 'video'],
  ['1-629', 'premanand', 'જેને જોઈએ તે આવો મોક્ષ માગવા રે લોલ', 'Jene joīe te āvo mokṣha māgvā re lol', 'Prapti ne Mahimana Pad', '', 'video'],
  ['1-5008', 'premanand', 'હોરી આઈ રે આઈ રે હોરી આઈ રે', 'Horī āī re āī re Horī āī re', 'Utsavna Pad', 'kafi', 'audio'],
  ['1-144', 'brahmanand', 'હરિ ભજતાં સુખ હોય સમજ મન', 'Hari bhajtā sukh hoy samaj man', 'Nityavidhi - Godi', 'darbari', ''],
  ['1-142', 'brahmanand', 'સંત સમાગમ કીજે હો નિશદિન', 'Sant samāgam kīje ho nishdin', 'Nityavidhi - Godi', 'kalavati', ''],
  ['1-143', 'brahmanand', 'સંત પરમ હિતકારી જગત માંહી', 'Sant param hitkārī jagat māhī', 'Nityavidhi - Godi', 'bhairavi', 'audio'],
  ['1-262', 'brahmanand', 'તારી મૂરતિ રે છે જો નેણુંનો શણગાર', 'Tārī mūrti re chhe jo neṇu no shaṇgār', 'Murtina Pad', '', ''],
  ['1-801', 'brahmanand', 'મારે મંદિરે પધારો માવા રે', 'Māre mandire padhāro māvā re', 'Leelana Pad', '', ''],
  ['1-410', 'brahmanand', 'રે શિર સાટે નટવરને વરીએ', 'Re shir sāṭe Naṭvarne varīe', 'Updeshna Pad', '', 'audio'],
  ['1-16', 'brahmanand', 'મૈં તો બંદી તેરી', 'Main to bandī terī', 'Prarthana', 'jog', ''],
  ['1-29', 'brahmanand', 'ભક્તવત્સલ હરિ બિરુદ તિહારો', 'Bhaktavatsal Hari birud tihāro', 'Prarthana', 'pilu', ''],
  ['1-35', 'brahmanand', 'મંદિરે પધારો પિયા શ્યામ સોહાગી', 'Mandire padhāro piyā Shyām sohāgī', 'Prarthana', 'yaman', ''],
  ['1-704', 'brahmanand', 'મૈં તો રમતા જોગીરામ મેરા ક્યા દુનિયાસે કામ', 'Mai to ramtā jogīrām merā kyā duniyāse kām', 'Prapti ne Mahimana Pad', 'bhairavi', ''],
  ['1-716', 'brahmanand', 'શ્યામ સુંદર રંગ ભીને ધન્ય સોઈ', 'Shyām sundar rang bhīne dhanya soī', 'Sant Mahima Pad', 'brindavani', ''],
  ['1-725', 'brahmanand', 'સાધુ સોઈ નાવ સંસારમેં', 'Sādhu soī nāv sansārme', 'Sant Mahima Pad', 'malkauns', ''],
  ['1-867', 'brahmanand', 'ભલા સહજાનંદ શ્યામ હમારા', 'Bhalā Sahajānand Shyām hamārā', 'Prakirna Pad', 'bageshri', ''],
  ['1-722', 'brahmanand', 'બલિહારી મૈં ઐસે સંતકી', 'Balihārī mai aise santkī', 'Sant Mahima Pad', 'hamsadhwani', ''],
  ['1-119', 'muktanand', 'ધીર ધુરંધરા શૂર સાચા ખરા', 'Dhīr dhurandharā shūr sāchā kharā', 'Prabhatiya', '', ''],
  ['1-424', 'muktanand', 'મોહનને ગમવાને ઇચ્છો માનની', 'Mohanne gamvāne īchchho mānnī', 'Updeshna Pad', '', 'audio'],
  ['1-428', 'muktanand', 'અનુભવી આનંદમાં બ્રહ્મરસના ભોગી રે', 'Anubhavī ānandmā Brahmarasnā bhogī re', 'Updeshna Pad', '', 'video'],
  ['1-404', 'muktanand', 'હરિ ભજતાં સહુ મોટપ પામે', 'Hari bhajtā sahu moṭap pāme', 'Updeshna Pad', '', 'video'],
  ['1-3', 'muktanand', 'મોહે તો તુમ હી એક આધારા', 'Mohe to tum hī ek ādhārā', 'Prarthana', 'desh sohini', ''],
  ['1-66', 'muktanand', 'રાત રહે પાછલી ચાર ઘટિકા તૈયે', 'Rāt rahe pāchhlī chār ghatikā taiye', 'Prabhatiya', 'kedar', ''],
  ['1-130', 'muktanand', 'દીજીએ દરશન દાન દયાનિધિ', 'Dījīe darashan dān dayānidhi', 'Prabhatiya', 'gurjaritodi', ''],
  ['1-184', 'muktanand', 'રે શ્યામ તમે સાચું નાણું', 'Re Shyām tame sāchu nāṇu', 'Leela Chintamani', 'gurjaritodi', ''],
  ['1-638', 'muktanand', 'હો રંગ લાગ્યા તો ઇસ બિધ રહેના હો', 'Ho rang lāgyā to is bidh rahenā ho', 'Prapti ne Mahimana Pad', 'jog', ''],
  ['1-710', 'muktanand', 'સંત જન સોઈ સદા મોહે ભાવે', 'Sant jan soī sadā mohe bhāve', 'Sant Mahima Pad', 'asavari', 'video'],
  ['1-712', 'muktanand', 'નારદ મેરે સંતસે અધિક ન કોઈ', 'Nārad mere santse adhik na koī', 'Sant Mahima Pad', 'yaman', 'video'],
  ['2-18', 'muktanand', 'કર મન શ્રીજી ચરનન પર પ્રીત', 'Kar man Shrījī charanan par prīt', 'Shri Harina Pad', 'bhupali', ''],
  ['1-478', 'nishkulanand', 'જનુની જીવો રે ગોપીચંદની', 'Janunī jīvo re Gopīchandnī', 'Updeshna Pad', '', 'audio'],
  ['1-480', 'nishkulanand', 'ત્યાગ ન ટકે રે વૈરાગ્ય વિના', 'Tyāg na ṭake re vairāgya vinā', 'Updeshna Pad', '', 'audio'],
  ['2-20', 'nishkulanand', 'મેં તો સુખના સિંધુ જોઈ રે બુદ્ધિ મારી ત્યાં બૂડી', 'Me to sukhnā sindhu joī re buddhi mārī tyā būḍī', 'Shri Harina Pad', '', 'audio video'],
  ['1-181', 'nishkulanand', 'હવે મારા વાલાને નહિ રે વિસારું રે', 'Have mārā vālāne nahi re visāru re', 'Leela Chintamani', '', ''],
  ['1-416', 'nishkulanand', 'સરલ વર્તવે છે સારું રે મનવા', 'Saral vartave chhe sāru re manvā', 'Updeshna Pad', 'bihag', ''],
  ['1-500', 'nishkulanand', 'મૈં હું આદિ અનાદિ આ તો સર્વે ઉપાધિ', 'Mai hu ādi anādi ā to sarve upādhi', 'Updeshna Pad', 'yaman', 'video'],
  ['1-415', 'nishkulanand', 'ધીરજ સમ નહિ ધન રે સંતો', 'Dhīraj sam nahi dhan re santo', 'Updeshna Pad', '', 'video'],
  ['1-241', 'devanand', 'વસંત અલૌકિક સંત અલૌકિક', 'Vasant alaukik sant alaukik', 'Utsavna Pad', 'sohini', ''],
  ['1-364', 'devanand', 'નાથના નેણમાં વા’લાનાં વેણમાં', 'Nāthnā neṇmā vā’lānā veṇmā', 'Murtina Pad', 'charukeshi', ''],
  ['2-9015', 'devanand', 'હસીને બોલાવી ચિત્ત ચોરી લીધું રે', 'Hasīne bolāvī chitta chorī līdhu re', 'Murtina Pad', 'bihag', 'audio'],
  ['1-388', 'devanand', 'કર પ્રભુ સંગાથે દૃઢ પ્રીતડી રે', 'Kar Prabhu sangāthe dradh prītḍī re', 'Updeshna Pad', '', ''],
  ['2-1426', 'devanand', 'સાચા સંત પરમ સુખદાઈ', 'Sāchā sant param sukhdāī', 'Sant Mahima Pad', '', 'video'],
  ['1-162', 'bhumanand', 'જમો થાળ જીવન જાઉં વારી', 'Jamo thāḷ Jīvan jāu vārī', 'Thal', 'bhupali', ''],
  ['1-754', 'bhumanand', 'સર્વે સખી જીવન જોવાને ચાલો રે', 'Sarve sakhī jīvan jovāne chālo re', 'Leelana Pad', '', 'audio'],
  ['1-163', 'dayanand', 'રૂડી રાંધી મેં રસિયાજી ખાંતે ખીચડી રે', 'Rūḍī rāndhī me Rasiyājī khānte khīchaḍī re', 'Thal', 'desh', ''],
  ['1-857', 'manjukeshanand', 'પ્રભુ તમ વિના મારું કોણ છે', 'Prabhu tam vinā māru koṇ chhe', 'Prakirna Pad', '', ''],
  ['2-9027', 'krushnanand', 'શોભે શોભે રસિકવર છેલ રે', 'Shobhe shobhe rasikvar chhel re', 'Murtina Pad', '', ''],
  ['1-800', 'krushnanand', 'મુંજા મેરમ સહજાનંદજી અસાંજે મોલ અચીજા', 'Munjā meram Sahajānandjī asānje mol achījā', 'Leelana Pad', 'kafi', 'audio'],
];

export const KIRTANS = ROWS.map(([id, poet, gu, latin, section, ragas, hear]) => ({
  id,
  poet,
  gu,
  latin,
  section,
  ragas: ragas ? ragas.split(' ') : [],
  // what Anirdesh's page for it has: a recording to play, a video, both or neither
  audio: hear.includes('audio'),
  video: hear.includes('video'),
}));

// ── Where to read and hear them ────────────────────────────────────────────
// Its page on Anirdesh: the words in Gujarati and in transliteration, and the
// site's own player where it has a recording.
export function kirtanUrl(id) {
  const [part, no] = String(id).split('-');
  return `https://www.anirdesh.com/kirtan/index.php?part=${Number(part)}&no=${Number(no)}`;
}
export const ANIRDESH = 'https://www.anirdesh.com/kirtan/';
// A poet's kirtans as sung, on the Kundaldham mandir's site (it lists
// hundreds of recordings a poet; none could be checked row by row, so it is
// offered per poet).
export const hearPoetUrl = (poet) => `https://www.swaminarayanbhagwan.org/en/kirtan/rachiyta/${poet}-swami`;

// ── Finding one ────────────────────────────────────────────────────────────
// Letters without their marks, so "sharan tihari" finds "sharaṇ tihārī".
export const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// The kirtans that match: by poet, by raga ('any' is every kirtan with a raga
// stated), only those with something to hear, and by words of the first line
// (either script), the poet's name or the section.
export function find({ poet = 'all', raga = 'all', heard = false, query = '' } = {}, rows = KIRTANS) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return rows.filter((k) => {
    if (poet !== 'all' && k.poet !== poet) return false;
    if (raga === 'any' ? !k.ragas.length : raga !== 'all' && !k.ragas.includes(raga)) return false;
    if (heard && !k.audio && !k.video) return false;
    if (!words.length) return true;
    const hay = `${fold(k.latin)} ${k.gu} ${fold(POETS[k.poet].name)} ${fold(k.section)}`;
    return words.every((w) => hay.includes(w));
  });
}

// The ragas the codex's kirtans are in, most sung first.
export function ragasSung(rows = KIRTANS) {
  const n = new Map();
  for (const k of rows) for (const r of k.ragas) n.set(r, (n.get(r) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, count]) => ({ id, count }));
}

// How many of a poet's kirtans are here.
export const kirtansOf = (poet, rows = KIRTANS) => rows.filter((k) => k.poet === poet).length;
