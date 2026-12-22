import { getTopic } from './topics.js'

/**
 * @typedef {object} Video
 * @property {string} videoId
 * @property {string} title
 * @property {string} description
 * @property {string} authorId
 * @property {string} author
 * @property {number} lengthSeconds
 * @property {number | null} viewCount
 * @property {number | null} likeCount
 * @property {number | null} published
 * @property {boolean | null} hasSources null when not known yet, as for the other signs of care
 * @property {boolean | null} hasChapters
 * @property {boolean | null} hasHumanCaptions
 * @property {number | null} sponsorShare
 */

/**
 * @typedef {object} Channel
 * @property {string} id
 * @property {string} name
 * @property {string[]} topics
 * @property {string} reason
 * @property {boolean} beginnerFriendly
 * @property {'trusted' | 'listed'} [tier] listed channels were recommended by others but not reviewed one by one
 * @property {boolean} [trusted] false only for channels the app found by itself
 * @property {number | null} medianViews
 * @property {number | null} [subscribers]
 */

export const MINIMUM_QUALITY = 0.45
export const MAXIMUM_POPULARITY_WEIGHT = 0.4

const WEIGHTS = { vouching: 0.4, match: 0.25, feedback: 0.2, care: 0.15 }
const LISTED_VOUCHING = 0.6
const CLICKBAIT_PENALTY = 0.3
const NEW_VIDEO_DAYS = 7
const GOOD_LIKE_RATE = 0.05

const CLICKBAIT_PHRASES = [
  /you won'?t believe/i,
  /\bgone (?:wrong|sexual)\b|\bwent wrong\b/i,
  /\bwhat happen(?:s|ed) next\b/i,
  /\b(?:will|going to) (?:shock|blow your mind)/i,
  /\b(?:insane|shocking|destroy(?:s|ed)|exposed)\b/i,
  /\bnobody (?:is talking|tells you)\b|\bthey don'?t want you to know\b/i
]

const clamp = (value) => Math.min(1, Math.max(0, value))
const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length

/**
 * @param {string} title
 * @returns {number} 0 for an ordinary title, 0.5 or more for clear clickbait
 */
export function clickbaitScore(title) {
  let score = CLICKBAIT_PHRASES.some(phrase => phrase.test(title)) ? 0.4 : 0

  // Words of up to 4 capitals are usually acronyms, such as NASA or BBC
  const words = title.match(/\p{L}[\p{L}']*/gu) ?? []
  const shouted = words.filter(word => word.length > 4 && word === word.toUpperCase() && word !== word.toLowerCase())
  const allCaps = words.length >= 3 && words.every(word => word === word.toUpperCase()) && shouted.length > 0

  if (allCaps) {
    score += 0.5
  } else if (shouted.length > 0) {
    score += 0.2
  } else if (words.some(word => /^(?:WRONG|WORST|FAIL|EPIC|OMG|WTF|WON'T|NEVER)$/.test(word))) {
    score += 0.15
  }

  if (/[!?]{2,}/.test(title)) { score += 0.25 }
  if ((title.match(/\p{Extended_Pictographic}/gu) ?? []).length >= 2) { score += 0.2 }

  return clamp(score)
}

/**
 * @param {Video} video
 * @param {Channel} channel
 * @param {string} topic
 */
function topicMatch(video, channel, topic) {
  const text = `${video.title} ${video.description ?? ''}`.toLowerCase()
  const mentioned = getTopic(topic)?.keywords.some(keyword => new RegExp(`(?<!\\p{L})${keyword}`, 'u').test(text)) ?? false

  if (!channel.topics.includes(topic)) { return mentioned ? 0.5 : 0 }
  if (channel.topics.length === 1) { return 1 }
  return mentioned ? 1 : 0.5
}

/**
 * @param {Video} video
 */
function care(video) {
  const known = [video.hasSources, video.hasChapters, video.hasHumanCaptions].filter(sign => sign != null).map(Number)

  if (video.sponsorShare != null) {
    // Nothing is lost for a short mention, and everything once a fifth of the video is sponsored
    known.push(clamp(1 - video.sponsorShare / 0.2))
  }

  return known.length === 0 ? 0.5 : mean(known)
}

/**
 * @param {Channel} channel
 * @returns {number} how strongly people have vouched for a channel, from 0 to 1
 */
function vouching(channel) {
  if (channel.trusted === false) { return 0 }
  return channel.tier === 'listed' ? LISTED_VOUCHING : 1
}

/**
 * How good a video is likely to be. Popularity plays no part.
 * @param {object} options
 * @param {Video} options.video
 * @param {Channel} options.channel
 * @param {string | null} options.topic null for a wildcard, which has no interest to match
 * @param {number} options.feedback 0 to 1, where 0.5 is neutral
 */
export function qualityScore({ video, channel, topic, feedback }) {
  let score = WEIGHTS.vouching * vouching(channel) +
    WEIGHTS.feedback * feedback +
    WEIGHTS.care * care(video)

  if (topic == null) {
    score /= 1 - WEIGHTS.match
  } else {
    score += WEIGHTS.match * topicMatch(video, channel, topic)
  }

  return clamp(score - CLICKBAIT_PENALTY * clickbaitScore(video.title))
}

/**
 * How well a video did for its own channel, so that small channels are not at a disadvantage.
 * @param {Video} video
 * @param {Channel} channel
 * @param {number} now
 * @returns {number} 0 to 1, where 0.5 is neutral or unknown
 */
export function popularityScore(video, channel, now) {
  const isNew = video.published != null && now - video.published < NEW_VIDEO_DAYS * 24 * 60 * 60 * 1000

  if (isNew || !video.viewCount) { return 0.5 }

  const signals = []
  if (channel.medianViews) {
    signals.push(clamp((Math.log2(video.viewCount / channel.medianViews) + 2) / 4))
  }
  if (video.likeCount) {
    signals.push(clamp(video.likeCount / video.viewCount / GOOD_LIKE_RATE))
  }

  return signals.length === 0 ? 0.5 : mean(signals)
}

/**
 * @param {number} quality
 * @param {number} popularity
 * @param {number} popularityWeight
 * @param {number} [minimumQuality]
 * @returns {number | null} null when the video is not good enough, however popular it is
 */
export function finalScore(quality, popularity, popularityWeight, minimumQuality = MINIMUM_QUALITY) {
  if (quality < minimumQuality) { return null }

  const weight = Math.min(MAXIMUM_POPULARITY_WEIGHT, Math.max(0, popularityWeight))
  return (1 - weight) * quality + weight * popularity
}
