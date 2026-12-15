// Written by scripts/lighter-cuts.mjs; do not edit by hand. Each folder under
// public/ and the models in it that have a lighter cut, <name>.lo.glb beside
// <name>.glb: the same mesh, bones and clips, maps at 1,024 texels at most.
// The shared loader (lib/three/gltf.js, through ./lighter.js) fetches it in
// place of the plain file at the mid and low levels.

export const LIGHTER = {
  'games/caribbean': ['fort', 'ghost', 'kraken', 'navy', 'pearl', 'port', 'skull'],
  'games/meshy': ['alanrails', 'amishcyborg', 'annie', 'arthricia', 'atlantean', 'bigmorty', 'birdperson', 'campaignmorty', 'cornvelious', 'cousinnicky', 'crocubot', 'cruiser', 'diane', 'drwong', 'evilrick', 'flippynips', 'frankenstein', 'frundlesman', 'gearhead', 'glexo', 'glipglop', 'hamurai', 'hemorrhage', 'jaguar', 'kingjellybean', 'kyle', 'loco-a', 'loco-b', 'loco-c', 'marsha', 'miles', 'millionants', 'morty', 'mortyjr', 'mrbeauregard', 'nancy', 'nebulon', 'needful', 'nimbus', 'noobnoob', 'pencilvester', 'phoenixperson', 'poncho', 'poopybutthole', 'rick', 'rickd3', 'rickprime', 'risotto', 'scaryterry', 'scroopy', 'simplerick', 'sleepygary', 'slickmorty', 'spacebeth', 'squanchy', 'storylord', 'supernova', 'ticketsguy', 'tommy', 'tricia', 'unity', 'vance', 'watert', 'xenonbloom', 'zeep'],
  'models/albuquerque': ['jesse-lab', 'jesse', 'walt'],
  'models/albuquerque/world': ['aztek', 'carwash', 'casa', 'dea', 'diner', 'doghouse', 'hank-house', 'house', 'jesse-house', 'kimo', 'laundry', 'motel', 'office', 'pest', 'pollos', 'suv'],
  'models/c137/rm': ['agencyguard', 'antsjohnson', 'armothy', 'babylegs', 'birdperch', 'birdperson-house', 'brainalyzer', 'citadel-exterior', 'creepymorty', 'croncar', 'cronhouse', 'deathstalker-a', 'deathstalker-b', 'dirlycar', 'fart', 'froopy-a', 'froopy-b', 'frundleshouse', 'gazorpazorpfield', 'gazorpgate', 'gearbig', 'giant', 'gloopnurse', 'gotron-ferret', 'gotron', 'heister-a', 'heister-b', 'heistotron', 'icet', 'jerry-ship', 'lilbits', 'mortymart', 'mrsneezy', 'mrspancakes', 'mrsrefrigerator', 'mytholog', 'needful-shop', 'nuptiamachine', 'nx5', 'omegadevice', 'photographyraptor', 'poptart', 'primedrone', 'purgebarn', 'purgecottage', 'purgesiren', 'realfakedoors', 'regularlegs', 'resortguest-a', 'resortguest-b', 'reversegiraffe', 'sewerrat', 'shmlo', 'shrimply', 'simman', 'snake-a', 'snake-b', 'snakeastronaut', 'snakerocket', 'spacebeth-ship', 'squanchy-house', 'storytrain', 'suburb-colonial', 'suburb-ranch', 'suburb-split', 'suckulent', 'thirstystep', 'toasterhouse', 'tophatjones', 'trunkperson', 'vindicators-ship', 'zigerion-ship'],
  'models/cockpit': ['jesse', 'rv-wing', 'walt'],
  'models/deathstar': ['obiwan'],
  'models/galaxy': ['bwing', 'gunboat', 'interdictor', 'munificent'],
  'models/galaxy/hero': ['awing', 'eta2', 'xwing'],
  'models/galaxy/kits': ['venator-corridor'],
  'models/galaxy/surface': ['cloudcity', 'cloudplaza', 'club', 'dexdiner', 'felwatertower', 'lothtemple', 'lothtower', 'seatosmonolith', 'stonehead'],
  'models/imperial': ['star-destroyer', 'tie-advanced', 'tie-bomber', 'tie-defender', 'tie-fighter', 'tie-interceptor', 'tie-striker'],
  'models/invincible': ['allen', 'cecil', 'civ-a', 'civ-b', 'civ-c', 'debbie', 'eve', 'flaxan', 'mark', 'mauler', 'omni-man', 'seismic', 'thragg'],
  'models/marvel': ['spiderman'],
  'models/music': ['harmonium', 'pavilion', 'sitar', 'tabla', 'tanpura'],
  'models/universe': ['death-star', 'rv-wings', 'xwing-traffic'],
  'models/universe/home': ['bayhq', 'beaconhq', 'benchhq', 'cabinethq', 'casehq', 'consolehq', 'crthq', 'dishhq', 'doorhq', 'handheldhq', 'holotablehq', 'lecternhq', 'rackhq', 'shelfhq', 'sofahq'],
  'models/universe/props': ['derelict', 'outpost'],
  'models/universe/war': ['councildread', 'fedbattleship', 'hacienda', 'superlab'],
};
