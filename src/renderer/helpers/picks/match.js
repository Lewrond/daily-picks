import { TOPICS, topicDistance } from './topics.js'

/** Subjects that are not on the map of interests but that many subscriptions are about. */
const OTHER_SUBJECTS = {
  gaming: ['gameplay', 'gaming', 'game', 'minecraft', 'fortnite', 'roblox', 'nintendo', 'xbox', 'playstation', 'ps5', 'speedrun', 'playthrough', 'walkthrough', 'let\'s play', 'pokemon', 'pokémon', 'zelda', 'mario', 'elden ring', 'gta', 'call of duty', 'steam deck'],
  sport: ['football', 'soccer', 'nba', 'nfl', 'ufc', 'boxing', 'premier league', 'goals', 'highlights', 'cricket', 'golf', 'tennis', 'formula 1', 'f1', 'wrestling'],
  fitness: ['workout', 'gym', 'fitness', 'muscle', 'weight loss', 'fat loss', 'bodybuild'],
  news: ['breaking', 'news', 'trump', 'election', 'president', 'minister', 'politic', 'ukraine'],
  comedy: ['prank', 'funny', 'funniest', 'try not to laugh', 'reacts', 'reaction', 'sketch comedy', 'challenge', 'memes'],
  vlogs: ['vlog', 'day in my life', 'day in the life', 'q&a', 'haul', 'my morning routine', 'storytime'],
  beauty: ['makeup', 'skincare', 'hairstyle', 'outfit', 'fashion'],
  money: ['crypto', 'bitcoin', 'stocks', 'investing', 'passive income', 'side hustle', 'make money'],
  'true-crime': ['murder', 'true crime', 'killer', 'interrogation', 'missing person'],
  gadgets: ['iphone', 'samsung', 'unboxing', 'review', 'laptop', 'smartphone', 'macbook', 'gpu'],
  'music-videos': ['official video', 'official music video', 'lyrics', 'official audio', 'feat.', 'live session']
}

const ENOUGH = 0.2
const ENOUGH_TITLES = 0.15
const MOST_TOPICS = 3
const NAME_WEIGHT = 0.3
const DESCRIPTION_WEIGHT = 0.5
const DESCRIPTION_LENGTH = 150

const escape = (text) => text.replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')
/** These begin many unrelated words, such as start, season and booking. */
const WHOLE_WORDS = new Set(['star', 'light', 'code', 'word', 'book', 'rock', 'cell', 'tree', 'sail', 'myth', 'gene', 'trade', 'house', 'plane'])
const ALWAYS_WHOLE_LENGTH = 3
const isWhole = (keyword) => keyword.length <= ALWAYS_WHOLE_LENGTH || WHOLE_WORDS.has(keyword)
const startsAWord = (keywords) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${keywords.map(keyword => escape(keyword) + (isWhole(keyword) ? 's?(?![\\p{L}\\p{N}])' : '')).join('|')})`, 'iu')

const SUBJECTS = [
  ...TOPICS.map(({ id, keywords }) => ({ id, isTopic: true, pattern: startsAWord(keywords) })),
  ...Object.entries(OTHER_SUBJECTS).map(([id, keywords]) => ({ id, isTopic: false, pattern: startsAWord(keywords) }))
]

const isNear = (topic, interests) => interests.some(interest => topicDistance(topic, interest) <= 1)

/** How much of a channel is about a subject. */
function shareOf({ pattern }, { name, videos }) {
  let score = 0
  for (const { title, description = '' } of videos) {
    if (pattern.test(title)) {
      score++
    } else if (pattern.test(description.slice(0, DESCRIPTION_LENGTH))) {
      score += DESCRIPTION_WEIGHT
    }
  }
  return score / Math.max(1, videos.length) + (pattern.test(name) ? NAME_WEIGHT : 0)
}

/**
 * Works out what a channel that nobody has described is about.
 * @param {{ name: string, videos: { title: string, description?: string }[] }} channel
 * @returns {string[]} up to three topics, the main one first, or none when it is unclear or about something else
 */
export function topicsOf(channel) {
  // Many channels put the same words under every video, such as "further reading", so descriptions alone say too little
  const isInTitles = ({ pattern }) => pattern.test(channel.name) ||
    channel.videos.filter(({ title }) => pattern.test(title)).length >= channel.videos.length * ENOUGH_TITLES

  const shares = SUBJECTS.filter(isInTitles).map(subject => ({ ...subject, share: shareOf(subject, channel) }))
    .filter(({ share }) => share >= ENOUGH)
    .sort((a, b) => b.share - a.share)
  const topics = shares.filter(({ isTopic }) => isTopic)
  const other = shares.find(({ isTopic }) => !isTopic)

  if (topics.length === 0 || other?.share >= topics[0].share) { return [] }
  return topics.slice(0, MOST_TOPICS).map(({ id }) => id)
}

/**
 * Compares what a channel makes with someone's interests. It only suggests: the person decides what to remove.
 * @param {object} channel
 * @param {string} channel.name
 * @param {string[]} [channel.topics] when the channel is on our own list
 * @param {{ title: string, description?: string }[]} channel.videos recent videos
 * @param {string[]} interests
 * @returns {{ result: 'match' | 'mismatch' | 'unclear', about?: string }}
 */
export function matchChannel({ name, topics, videos }, interests) {
  if (topics?.length > 0) {
    return topics.some(topic => isNear(topic, interests)) ? { result: 'match' } : { result: 'mismatch', about: topics[0] }
  }

  let matching = 0
  let other = { id: null, share: 0 }

  for (const subject of SUBJECTS) {
    const { id, isTopic } = subject
    const share = shareOf(subject, { name, videos })

    if (isTopic && isNear(id, interests)) {
      matching = Math.max(matching, share)
    } else if (share > other.share) {
      other = { id, share }
    }
  }

  // When in doubt the channel is kept off the list of suggestions
  if (matching >= ENOUGH && matching >= other.share / 2) { return { result: 'match' } }
  return other.share >= ENOUGH ? { result: 'mismatch', about: other.id } : { result: 'unclear' }
}
