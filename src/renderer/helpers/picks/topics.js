/**
 * @typedef {{ id: string, area: string, keywords: string[], near: string[] }} Topic
 */

// Keywords match the start of a word, so `sculpt` covers sculptor and sculpture.
/** @type {Record<string, Record<string, string[]>>} */
const AREAS = {
  science: {
    physics: ['physic', 'quantum', 'relativity', 'particle', 'gravity', 'light'],
    chemistry: ['chemi', 'molecul', 'reaction', 'element', 'compound'],
    astronomy: ['astronom', 'planet', 'galax', 'telescope', 'star', 'cosm', 'universe', 'nasa'],
    maths: ['math', 'geometry', 'theorem', 'algebra', 'number', 'proof', 'calculus'],
    biology: ['biolog', 'evolution', 'cell', 'gene', 'dna', 'organism'],
    medicine: ['medic', 'anatomy', 'disease', 'surgeon', 'immune', 'virus'],
    neuroscience: ['neuro', 'brain', 'percept', 'memory']
  },
  nature: {
    geology: ['geolog', 'volcan', 'rock', 'mineral', 'tectonic', 'fossil', 'earthquake'],
    botany: ['botan', 'plant', 'tree', 'flower', 'moss', 'seed'],
    wildlife: ['wildlife', 'animal', 'mammal', 'predator', 'ecosystem', 'species'],
    birds: ['bird', 'owl', 'feather', 'migration'],
    insects: ['insect', 'ant', 'bee', 'beetle', 'spider', 'butterfl'],
    oceans: ['ocean', 'sea', 'marine', 'whale', 'reef', 'deep sea', 'fish'],
    fungi: ['fung', 'mushroom', 'mycel', 'lichen'],
    weather: ['weather', 'climate', 'storm', 'cloud', 'tornado'],
    dinosaurs: ['dinosaur', 'palaeo', 'paleo', 'fossil', 'extinct']
  },
  arts: {
    painting: ['paint', 'canvas', 'portrait', 'watercolo', 'fresco'],
    drawing: ['draw', 'sketch', 'illustrat', 'ink'],
    sculpture: ['sculpt', 'statue', 'marble', 'bronze'],
    photography: ['photo', 'camera', 'darkroom', 'lens'],
    film: ['film', 'cinema', 'director', 'editing', 'movie'],
    animation: ['animat', 'stop motion', 'cartoon'],
    dance: ['dance', 'ballet', 'choreograph'],
    theatre: ['theatre', 'theater', 'stage', 'actor', 'shakespeare'],
    puppetry: ['puppet', 'marionette'],
    literature: ['book', 'novel', 'literature', 'author', 'reading', 'fiction'],
    poetry: ['poem', 'poet', 'verse']
  },
  music: {
    'classical-music': ['classical', 'orchestra', 'symphony', 'piano', 'bach', 'beethoven', 'opera'],
    jazz: ['jazz', 'improvis', 'saxophone'],
    'music-theory': ['music theory', 'harmony', 'chord', 'rhythm', 'melody', 'scale'],
    'instrument-making': ['luthier', 'guitar', 'violin', 'instrument', 'synth'],
    'folk-music': ['folk', 'traditional music', 'ballad', 'throat singing']
  },
  craft: {
    woodworking: ['wood', 'joinery', 'carpent', 'furniture', 'timber'],
    metalwork: ['metal', 'blacksmith', 'forge', 'weld', 'machinist', 'lathe'],
    ceramics: ['ceramic', 'pottery', 'potter', 'clay', 'kiln', 'porcelain'],
    textiles: ['textile', 'weav', 'sewing', 'knit', 'embroider', 'fabric', 'costume'],
    glass: ['glass'],
    restoration: ['restor', 'conservat', 'repair'],
    clocks: ['clock', 'watchmak', 'horolog'],
    cooking: ['cook', 'recipe', 'bread', 'ferment', 'cuisine', 'food'],
    gardening: ['garden', 'allotment', 'compost', 'vegetable']
  },
  history: {
    history: ['history', 'historical', 'century', 'war', 'revolution'],
    archaeology: ['archaeolog', 'archeolog', 'excavat', 'artefact', 'artifact', 'neolithic'],
    'ancient-world': ['ancient', 'rome', 'roman', 'greek', 'egypt', 'mesopotamia'],
    'medieval-world': ['medieval', 'castle', 'knight', 'viking', 'monast'],
    'art-history': ['art history', 'renaissance', 'museum', 'impressionis', 'baroque'],
    maritime: ['ship', 'sail', 'navy', 'lighthouse', 'shipwreck']
  },
  ideas: {
    philosophy: ['philosoph', 'ethic', 'plato', 'kant', 'existential'],
    psychology: ['psycholog', 'behavio', 'emotion', 'bias'],
    linguistics: ['language', 'linguist', 'etymolog', 'grammar', 'accent', 'word'],
    economics: ['econom', 'trade', 'inflation', 'market'],
    mythology: ['myth', 'folklore', 'legend', 'gods'],
    anthropology: ['anthropolog', 'culture', 'tribe', 'ritual']
  },
  making: {
    engineering: ['engineer', 'machine', 'mechanism', 'bridge', 'turbine'],
    electronics: ['electronic', 'circuit', 'transistor', 'solder', 'oscilloscope'],
    computing: ['comput', 'program', 'algorithm', 'code', 'software', 'cpu'],
    robotics: ['robot'],
    aviation: ['aviation', 'aircraft', 'plane', 'flight', 'pilot'],
    trains: ['train', 'railway', 'locomotive', 'steam engine']
  },
  places: {
    architecture: ['architect', 'building', 'cathedral', 'house'],
    'urban-design': ['urban', 'city', 'cities', 'street', 'transport'],
    geography: ['geograph', 'map', 'border', 'country', 'island', 'river'],
    travel: ['travel', 'journey', 'expedition', 'village', 'walking']
  }
}

const NEIGHBOURS = [
  ['physics', 'astronomy'], ['physics', 'maths'], ['physics', 'engineering'], ['biology', 'medicine'],
  ['biology', 'chemistry'], ['biology', 'wildlife'], ['biology', 'botany'], ['biology', 'fungi'], ['neuroscience', 'psychology'],
  ['neuroscience', 'medicine'], ['maths', 'computing'], ['geology', 'dinosaurs'], ['geology', 'oceans'],
  ['geology', 'geography'], ['botany', 'gardening'], ['botany', 'fungi'], ['wildlife', 'birds'],
  ['wildlife', 'insects'], ['wildlife', 'oceans'], ['weather', 'geography'], ['painting', 'drawing'],
  ['painting', 'art-history'], ['sculpture', 'art-history'], ['sculpture', 'ceramics'], ['drawing', 'animation'],
  ['photography', 'film'], ['film', 'animation'], ['dance', 'theatre'], ['theatre', 'puppetry'],
  ['literature', 'poetry'], ['literature', 'mythology'], ['classical-music', 'music-theory'], ['jazz', 'music-theory'],
  ['folk-music', 'anthropology'], ['instrument-making', 'woodworking'], ['metalwork', 'clocks'],
  ['metalwork', 'engineering'], ['ceramics', 'glass'], ['restoration', 'art-history'], ['restoration', 'clocks'],
  ['cooking', 'gardening'], ['history', 'archaeology'], ['history', 'ancient-world'], ['history', 'medieval-world'],
  ['history', 'maritime'], ['history', 'art-history'], ['archaeology', 'ancient-world'], ['ancient-world', 'mythology'],
  ['philosophy', 'psychology'], ['linguistics', 'anthropology'], ['engineering', 'robotics'], ['engineering', 'aviation'],
  ['engineering', 'trains'], ['electronics', 'computing'], ['electronics', 'robotics'],
  ['architecture', 'urban-design'], ['architecture', 'engineering'], ['geography', 'travel'], ['urban-design', 'trains']
]

/** @type {Topic[]} */
export const TOPICS = Object.entries(AREAS).flatMap(([area, topics]) => {
  return Object.entries(topics).map(([id, keywords]) => ({
    id,
    area,
    keywords,
    near: NEIGHBOURS.filter(pair => pair.includes(id)).map(([a, b]) => a === id ? b : a)
  }))
})

/** @type {Map<string, Topic>} */
const TOPICS_BY_ID = new Map(TOPICS.map(topic => [topic.id, topic]))

/**
 * @param {string} id
 */
export function getTopic(id) {
  return TOPICS_BY_ID.get(id)
}

/**
 * 0 is the same topic, 1 a neighbour, 2 the same area and 3 unrelated.
 * @param {string} a
 * @param {string} b
 * @returns {0 | 1 | 2 | 3}
 */
export function topicDistance(a, b) {
  if (a === b) { return 0 }

  const first = TOPICS_BY_ID.get(a)
  const second = TOPICS_BY_ID.get(b)

  if (first?.near.includes(b)) { return 1 }
  return first && second && first.area === second.area ? 2 : 3
}

/**
 * Picks topics far from what someone already enjoys, least recently used first.
 * @param {object} options
 * @param {number} options.count
 * @param {string[]} options.interests
 * @param {string[]} options.recent topics watched lately
 * @param {string[]} options.blocked
 * @param {string[]} options.resting
 * @param {Record<string, string>} options.lastUsed day key by topic
 * @param {string[]} options.available topics with something to offer, in the order used to break ties
 * @returns {string[]}
 */
export function chooseWildcardTopics({ count, interests, recent, blocked, resting, lastUsed, available }) {
  const excluded = new Set([...blocked, ...resting])
  const familiar = [...interests, ...recent]

  return available
    .filter(topic => !excluded.has(topic))
    .map(topic => ({ topic, distance: Math.min(3, ...familiar.map(other => topicDistance(topic, other))) }))
    .filter(({ distance }) => distance >= 2)
    .sort((a, b) => {
      return b.distance - a.distance || (lastUsed[a.topic] ?? '').localeCompare(lastUsed[b.topic] ?? '')
    })
    .slice(0, count)
    .map(({ topic }) => topic)
}
