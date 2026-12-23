import { seededOrder } from './day.js'
import { MINIMUM_QUALITY, clickbaitScore, finalScore, popularityScore, qualityScore } from './score.js'

/**
 * @typedef {import('./score.js').Video} Video
 * @typedef {import('./score.js').Channel} Channel
 * @typedef {'trusted' | 'listed' | 'found' | 'small-creator' | 'liked-similar' | 'outside-interests' | 'cites-sources' | 'channel-standout'} Reason
 * @typedef {{ video: Video, channelId: string, topic: string, isWildcard: boolean, reasons: Reason[], source?: { name: string, url: string | null } }} Pick
 * @typedef {{ video: Video, channel: Channel, topic: string, isWildcard: boolean, score: number, feedback: number, popularity: number }} Scored
 */

const WILDCARD_MINIMUM_QUALITY = 0.55
const SMALL_CREATOR_SUBSCRIBERS = 100_000
/** Stands in for the subscriber count until that is known. */
const LESSER_KNOWN_VIEWS = 50_000
const SMALL_CREATOR_SHARE = 1 / 3
const SMALL_CREATOR_MINIMUM_PICKS = 3
const LONG_VIDEO_SECONDS = 40 * 60
const SHORT_SECONDS = 60
const MAXIMUM_CLICKBAIT = 0.5
const MIXED_DAY_SIZE = 4
const RESERVE_COUNT = 10
const LIKED = 0.65
const STANDOUT = 0.75

const MINIMUM_TITLE_LENGTH = 8

/**
 * A title without capitals, spaces and punctuation, to recognise a video that was uploaded again.
 * @param {string} title
 * @returns {string | null} null when it is too short to say anything
 */
export function titleKey(title) {
  const key = title.toLowerCase().normalize('NFKD').replaceAll(/[^\p{L}\p{N}]/gu, '')
  return key.length < MINIMUM_TITLE_LENGTH ? null : key
}

/**
 * @param {Video} a
 * @param {Video} b
 */
export function isSameVideo(a, b) {
  return a.videoId === b.videoId || (titleKey(a.title) !== null && titleKey(a.title) === titleKey(b.title))
}

const isLong = ({ video }) => video.lengthSeconds > LONG_VIDEO_SECONDS

/**
 * @param {Channel} channel
 * @returns {boolean | null} null when nothing is known about its size
 */
function isSmall({ subscribers, medianViews }) {
  if (subscribers != null) { return subscribers < SMALL_CREATOR_SUBSCRIBERS }
  return medianViews == null ? null : medianViews < LESSER_KNOWN_VIEWS
}

const isSmallCreator = ({ channel }) => isSmall(channel) === true
const isEstablished = ({ channel }) => isSmall(channel) === false

/**
 * Turns candidates into a day's picks. The same input always gives the same result.
 * @param {object} options
 * @param {string} options.dayKey
 * @param {number} options.now
 * @param {{ video: Video, channel: Channel }[]} options.candidates
 * @param {string[]} options.topicSlots one interest per slot, from `allocateSlots`
 * @param {string[]} options.wildcardTopics one topic per wildcard
 * @param {string[]} options.fallbackTopics interests that can take over a slot nobody could fill, best first
 * @param {string[]} options.blocked
 * @param {Set<string>} options.excludedVideoIds watched or already offered
 * @param {Set<string>} [options.excludedTitles] of videos already offered, from `titleKey`
 * @param {Set<string>} options.subscribedIds
 * @param {Set<string>} options.hiddenChannelIds
 * @param {Set<string>} [options.recentChannelIds] channels offered in the last few days
 * @param {Set<string>} [options.checkedVideoIds] just checked for this day, so they go first instead of making room for one that was not
 * @param {(channelId: string, topic: string) => number} options.feedbackFor
 * @param {number} options.popularityWeight
 * @returns {{ picks: Pick[], reserves: Pick[], short: boolean }}
 */
export function choosePicks(options) {
  const { dayKey, topicSlots, wildcardTopics, fallbackTopics } = options
  const eligible = options.candidates.filter(candidate => isEligible(candidate, options))

  /** @type {Map<string, Scored[]>} */
  const rankings = new Map()

  const rank = (topic, isWildcard) => {
    const key = `${isWildcard}:${topic}`
    if (!rankings.has(key)) {
      rankings.set(key, rankForTopic(eligible, topic, isWildcard, options))
    }
    return rankings.get(key)
  }

  /** @type {Scored[]} */
  const chosen = []
  // Two channels can share one video, so a different channel is not enough
  const clashes = (a, b) => a.channel.id === b.channel.id || isSameVideo(a.video, b.video)
  const isFree = (scored, ignoring) => !chosen.some(other => other !== ignoring && clashes(other, scored))

  const fill = (topic, isWildcard) => {
    const best = rank(topic, isWildcard).find(scored => isFree(scored))
    if (best) { chosen.push(best) }
    return best != null
  }

  const slots = [
    ...topicSlots.map(topic => ({ topic, isWildcard: false })),
    ...wildcardTopics.map(topic => ({ topic, isWildcard: true }))
  ]
  for (const { topic, isWildcard } of slots) {
    if (!fill(topic, isWildcard)) {
      fallbackTopics.some(fallback => fill(fallback, false))
    }
  }

  /** Swaps the weakest matching pick for the best alternative on the same topic. */
  const swap = (isUnwanted, isWanted, isStillFine = () => true) => {
    const weakestFirst = chosen.filter(isUnwanted).sort((a, b) => a.score - b.score)

    for (const old of weakestFirst) {
      const replacement = rank(old.topic, old.isWildcard).find(scored => {
        return isWanted(scored) && isFree(scored, old) &&
          isStillFine(chosen.map(pick => pick === old ? scored : pick))
      })

      if (replacement) {
        chosen[chosen.indexOf(old)] = replacement
        return true
      }
    }
    return false
  }

  const wantedSmall = chosen.length >= SMALL_CREATOR_MINIMUM_PICKS ? Math.ceil(chosen.length * SMALL_CREATOR_SHARE) : 0
  while (chosen.filter(isSmallCreator).length < wantedSmall) {
    if (!swap(scored => !isSmallCreator(scored), isSmallCreator)) { break }
  }

  if (chosen.length >= MIXED_DAY_SIZE && !chosen.some(isEstablished)) {
    swap(() => true, isEstablished, picks => picks.filter(isSmallCreator).length >= wantedSmall)
  }

  const smallCount = Math.min(wantedSmall, chosen.filter(isSmallCreator).length)
  const hadEstablished = chosen.some(isEstablished)
  const keepsMix = (picks) => {
    return picks.filter(isSmallCreator).length >= smallCount && (!hadEstablished || picks.some(isEstablished))
  }
  while (chosen.filter(isLong).length > chosen.length / 2) {
    if (!swap(isLong, scored => !isLong(scored), keepsMix)) { break }
  }

  const reserves = []
  const spares = [...new Set([...topicSlots, ...fallbackTopics])].flatMap(topic => rank(topic, false))
    .concat(wildcardTopics.flatMap(topic => rank(topic, true)))
    .sort(compare(dayKey))
  for (const spare of spares) {
    if (reserves.length === RESERVE_COUNT) { break }
    if (isFree(spare) && !reserves.some(other => clashes(other, spare))) { reserves.push(spare) }
  }

  return {
    picks: arrange(chosen).map(toPick),
    reserves: reserves.map(toPick),
    short: chosen.length < slots.length
  }
}

/**
 * @param {{ video: Video, channel: Channel }} candidate
 * @param {Parameters<typeof choosePicks>[0]} options
 */
function isEligible({ video, channel }, { blocked, excludedVideoIds, excludedTitles, subscribedIds, hiddenChannelIds }) {
  return !subscribedIds.has(channel.id) &&
    !hiddenChannelIds.has(channel.id) &&
    !excludedVideoIds.has(video.videoId) &&
    !excludedTitles?.has(titleKey(video.title)) &&
    !channel.topics.some(topic => blocked.includes(topic)) &&
    !video.liveNow &&
    !video.isUpcoming &&
    // Live and upcoming videos have no length yet, so an unknown length is left out too
    video.lengthSeconds > SHORT_SECONDS &&
    clickbaitScore(video.title) < MAXIMUM_CLICKBAIT
}

/**
 * @param {{ video: Video, channel: Channel }[]} eligible
 * @param {string} topic
 * @param {boolean} isWildcard
 * @param {Parameters<typeof choosePicks>[0]} options
 * @returns {Scored[]}
 */
function rankForTopic(eligible, topic, isWildcard, { dayKey, now, feedbackFor, popularityWeight, recentChannelIds, checkedVideoIds }) {
  return eligible
    .filter(({ channel }) => channel.topics.includes(topic) && !(isWildcard && channel.tier === 'listed'))
    .map(({ video, channel }) => {
      const feedback = feedbackFor(channel.id, topic)
      const quality = qualityScore({ video, channel, topic: isWildcard ? null : topic, feedback })
      const popularity = popularityScore(video, channel, now)
      const score = finalScore(quality, popularity, popularityWeight, isWildcard ? WILDCARD_MINIMUM_QUALITY : MINIMUM_QUALITY)

      return { video, channel, topic, isWildcard, score, feedback, popularity, isRecent: recentChannelIds?.has(channel.id) ?? false, isChecked: checkedVideoIds?.has(video.videoId) ?? false }
    })
    .filter(({ score }) => score != null)
    .sort(compare(dayKey))
}

/**
 * @param {string} dayKey
 */
function compare(dayKey) {
  return (a, b) => {
    return Number(b.isChecked) - Number(a.isChecked) ||
      Number(a.isRecent) - Number(b.isRecent) ||
      b.score - a.score ||
      Number(b.isWildcard && b.channel.beginnerFriendly) - Number(a.isWildcard && a.channel.beginnerFriendly) ||
      seededOrder(dayKey, a.video.videoId) - seededOrder(dayKey, b.video.videoId)
  }
}

/**
 * Spreads wildcards between the other picks, never first.
 * @param {Scored[]} chosen
 */
function arrange(chosen) {
  const wildcards = chosen.filter(({ isWildcard }) => isWildcard)
  const arranged = chosen.filter(({ isWildcard }) => !isWildcard)
  const gap = Math.max(1, Math.ceil(arranged.length / (wildcards.length + 1)))

  wildcards.forEach((wildcard, index) => arranged.splice((gap + 1) * index + gap, 0, wildcard))
  return arranged
}

/**
 * @param {Scored} scored
 * @returns {Pick}
 */
function toPick({ video, channel, topic, isWildcard, feedback, popularity }) {
  /** @type {Reason[]} */
  const reasons = []
  if (isWildcard) { reasons.push('outside-interests') }
  if (channel.source) {
    reasons.push('found')
  } else if (channel.trusted !== false) { reasons.push(channel.tier === 'listed' ? 'listed' : 'trusted') }
  if (isSmall(channel)) { reasons.push('small-creator') }
  if (feedback >= LIKED) { reasons.push('liked-similar') }
  if (video.hasSources) { reasons.push('cites-sources') }
  if (popularity >= STANDOUT) { reasons.push('channel-standout') }

  return { video, channelId: channel.id, topic, isWildcard, reasons, ...(channel.source ? { source: channel.source } : {}) }
}
