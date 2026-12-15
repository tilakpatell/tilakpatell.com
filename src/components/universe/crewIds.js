// The crews' ids alone (crews.js's CREWS, in its order), for what needs to
// know which ships there are and nothing any crew says: the wallet
// (economy.js), which every page loads, took the whole of crews.js for these
// few words, 120 kB of lines, 40 kB of every first visit's download.
// crewIds.test.js holds the two together.
export const CREW_IDS = ['cruiser', 'xwing', 'falcon', 'rv', 'destroyer'];
