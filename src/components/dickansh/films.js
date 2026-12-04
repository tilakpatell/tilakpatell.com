// What the net centre's computer knows: Telugu films, each with who made
// it and who is in it, and the three places a film's row leads to: its
// trailer, where it can be watched, and what r/tollywood made of it. Every
// link is a search on one of those three sites, built here from the title
// (./films.test.js holds them to it).

export const SHELVES = [
  { id: 'all', name: 'All films' },
  { id: 'bunny', name: 'Allu Arjun' },
  { id: 'mass', name: 'Mass' },
  { id: 'epic', name: 'Epics' },
  { id: 'class', name: 'Class' },
  { id: 'laughs', name: 'Laughs' },
  { id: 'classic', name: 'Classics' },
];

// title, in Telugu, year, director, cast, shelves
const ROWS = [
  ['Pushpa 2: The Rule', 'పుష్ప 2: ది రూల్', 2024, 'Sukumar', 'Allu Arjun, Rashmika Mandanna, Fahadh Faasil', 'bunny mass'],
  ['Pushpa: The Rise', 'పుష్ప: ది రైజ్', 2021, 'Sukumar', 'Allu Arjun, Rashmika Mandanna, Fahadh Faasil', 'bunny mass'],
  ['Ala Vaikunthapurramuloo', 'అల వైకుంఠపురములో', 2020, 'Trivikram Srinivas', 'Allu Arjun, Pooja Hegde', 'bunny class'],
  ['Sarrainodu', 'సరైనోడు', 2016, 'Boyapati Srinu', 'Allu Arjun, Rakul Preet Singh', 'bunny mass'],
  ['Race Gurram', 'రేసుగుర్రం', 2014, 'Surender Reddy', 'Allu Arjun, Shruti Haasan', 'bunny mass laughs'],
  ['Julayi', 'జులాయి', 2012, 'Trivikram Srinivas', 'Allu Arjun, Ileana D’Cruz', 'bunny laughs'],
  ['Vedam', 'వేదం', 2010, 'Krish Jagarlamudi', 'Allu Arjun, Anushka Shetty, Manoj Manchu', 'bunny class'],
  ['Arya 2', 'ఆర్య 2', 2009, 'Sukumar', 'Allu Arjun, Kajal Aggarwal', 'bunny'],
  ['Arya', 'ఆర్య', 2004, 'Sukumar', 'Allu Arjun, Anu Mehta', 'bunny class'],
  ['Baahubali: The Beginning', 'బాహుబలి: ది బిగినింగ్', 2015, 'S. S. Rajamouli', 'Prabhas, Rana Daggubati, Anushka Shetty', 'epic'],
  ['Baahubali 2: The Conclusion', 'బాహుబలి 2: ది కన్‌క్లూజన్', 2017, 'S. S. Rajamouli', 'Prabhas, Rana Daggubati, Anushka Shetty', 'epic'],
  ['RRR', 'ఆర్ఆర్ఆర్', 2022, 'S. S. Rajamouli', 'N. T. Rama Rao Jr., Ram Charan', 'epic mass'],
  ['Magadheera', 'మగధీర', 2009, 'S. S. Rajamouli', 'Ram Charan, Kajal Aggarwal', 'epic'],
  ['Eega', 'ఈగ', 2012, 'S. S. Rajamouli', 'Nani, Samantha, Sudeep', 'epic laughs'],
  ['Kalki 2898 AD', 'కల్కి 2898 AD', 2024, 'Nag Ashwin', 'Prabhas, Deepika Padukone, Amitabh Bachchan', 'epic'],
  ['Salaar: Part 1 – Ceasefire', 'సలార్', 2023, 'Prashanth Neel', 'Prabhas, Prithviraj Sukumaran', 'mass'],
  ['HanuMan', 'హను-మాన్', 2024, 'Prasanth Varma', 'Teja Sajja', 'epic'],
  ['Devara: Part 1', 'దేవర', 2024, 'Koratala Siva', 'N. T. Rama Rao Jr., Saif Ali Khan', 'mass'],
  ['Rangasthalam', 'రంగస్థలం', 2018, 'Sukumar', 'Ram Charan, Samantha', 'mass class'],
  ['Dasara', 'దసరా', 2023, 'Srikanth Odela', 'Nani, Keerthy Suresh', 'mass'],
  ['Pokiri', 'పోకిరి', 2006, 'Puri Jagannadh', 'Mahesh Babu, Ileana D’Cruz', 'mass'],
  ['Athadu', 'అతడు', 2005, 'Trivikram Srinivas', 'Mahesh Babu, Trisha', 'mass class'],
  ['Okkadu', 'ఒక్కడు', 2003, 'Gunasekhar', 'Mahesh Babu, Bhumika Chawla', 'mass'],
  ['Arjun Reddy', 'అర్జున్ రెడ్డి', 2017, 'Sandeep Reddy Vanga', 'Vijay Deverakonda, Shalini Pandey', 'class'],
  ['Jersey', 'జెర్సీ', 2019, 'Gowtam Tinnanuri', 'Nani, Shraddha Srinath', 'class'],
  ['Mahanati', 'మహానటి', 2018, 'Nag Ashwin', 'Keerthy Suresh, Dulquer Salmaan', 'class'],
  ['Sita Ramam', 'సీతా రామం', 2022, 'Hanu Raghavapudi', 'Dulquer Salmaan, Mrunal Thakur', 'class'],
  ['Lucky Baskhar', 'లక్కీ భాస్కర్', 2024, 'Venky Atluri', 'Dulquer Salmaan, Meenakshi Chaudhary', 'class'],
  ['Manam', 'మనం', 2014, 'Vikram Kumar', 'Akkineni Nageswara Rao, Nagarjuna, Naga Chaitanya', 'class'],
  ['Bommarillu', 'బొమ్మరిల్లు', 2006, 'Bhaskar', 'Siddharth, Genelia', 'class laughs'],
  ['Happy Days', 'హ్యాపీ డేస్', 2007, 'Sekhar Kammula', 'Varun Sandesh, Tamannaah', 'class'],
  ['Pelli Choopulu', 'పెళ్ళి చూపులు', 2016, 'Tharun Bhascker', 'Vijay Deverakonda, Ritu Varma', 'laughs class'],
  ['Jathi Ratnalu', 'జాతి రత్నాలు', 2021, 'Anudeep K. V.', 'Naveen Polishetty, Priyadarshi, Rahul Ramakrishna', 'laughs'],
  ['DJ Tillu', 'డీజే టిల్లు', 2022, 'Vimal Krishna', 'Siddhu Jonnalagadda, Neha Shetty', 'laughs'],
  ['C/o Kancharapalem', 'కేరాఫ్ కంచరపాలెం', 2018, 'Venkatesh Maha', 'Subba Rao, Radha Bessy', 'class'],
  ['Shiva', 'శివ', 1989, 'Ram Gopal Varma', 'Nagarjuna, Amala', 'classic mass'],
  ['Sankarabharanam', 'శంకరాభరణం', 1980, 'K. Viswanath', 'J. V. Somayajulu, Manju Bhargavi', 'classic class'],
  ['Mayabazar', 'మాయాబజార్', 1957, 'K. V. Reddy', 'N. T. Rama Rao, Savitri, S. V. Ranga Rao', 'classic epic'],
];

const q = (s) => encodeURIComponent(s);

export const FILMS = ROWS.map(([title, te, year, director, cast, shelves]) => ({
  title,
  te,
  year,
  director,
  cast,
  shelves: shelves.split(' '),
  links: [
    { label: 'Trailer', where: 'YouTube', href: `https://www.youtube.com/results?search_query=${q(`${title} ${year} Telugu trailer`)}` },
    { label: 'Where to watch', where: 'JustWatch', href: `https://www.justwatch.com/in/search?q=${q(title)}` },
    { label: 'The talk', where: 'r/tollywood', href: `https://www.reddit.com/r/tollywood/search/?q=${q(title)}&restrict_sr=1` },
  ],
}));

// the subreddit itself, for the desktop's own shortcut
export const FORUM = { name: 'r/tollywood', href: 'https://www.reddit.com/r/tollywood/' };

// the films on a shelf whose title, maker or cast has the words typed
export function find(shelf = 'all', words = '') {
  const w = words.trim().toLowerCase();
  return FILMS.filter((f) => (shelf === 'all' || f.shelves.includes(shelf)) && (!w || `${f.title} ${f.te} ${f.director} ${f.cast} ${f.year}`.toLowerCase().includes(w)));
}
