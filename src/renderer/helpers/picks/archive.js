import { seededOrder } from './day.js'
import { clickbaitScore, finalScore, popularityScore, qualityScore } from './score.js'

const YEAR = 365 * 24 * 60 * 60 * 1000
const SHORT_SECONDS = 60
const MAXIMUM_CLICKBAIT = 0.5
/** Videos this close to the best are equally welcome, or it would always be a hit the subscriber has seen. */
const CLOSE_ENOUGH = 0.1

/**
 * Puts the subscriptions in the order they take turns: longest ago first, then by chance.
 * @template {{ id: string }} T
 * @param {T[]} channels
 * @param {string} dayKey
 * @param {Record<string, string>} lastOffered day key by channel id
 * @returns {T[]}
 */
export function takeTurns(channels, dayKey, lastOffered) {
  return channels.toSorted((a, b) => {
    return (lastOffered[a.id] ?? '').localeCompare(lastOffered[b.id] ?? '') || seededOrder(dayKey, a.id) - seededOrder(dayKey, b.id)
  })
}

/**
 * Picks good older videos from someone's own subscriptions, one per channel.
 * @param {object} options
 * @param {string} options.dayKey
 * @param {number} options.now
 * @param {{ id: string, videos: import('./score.js').Video[], medianViews: number | null }[]} options.channels
 * @param {number} options.count
 * @param {Set<string>} options.excludedVideoIds
 * @param {Record<string, string>} options.lastOffered day key by channel id
 * @param {(channelId: string) => number} options.feedbackFor
 * @param {number} options.popularityWeight
 * @returns {import('./choose.js').Pick[]}
 */
export function chooseArchive({ dayKey, now, channels, count, excludedVideoIds, lastOffered, feedbackFor, popularityWeight }) {
  const picks = []

  for (const { id, videos, medianViews } of takeTurns(channels, dayKey, lastOffered)) {
    if (picks.length === count) { break }

    // Subscribing is as good as vouching for a channel
    const channel = { id, topics: [], medianViews }
    const good = videos
      .filter(video => {
        return video.published != null && now - video.published > YEAR && !excludedVideoIds.has(video.videoId) &&
          !video.liveNow && !video.isUpcoming && video.lengthSeconds > SHORT_SECONDS && clickbaitScore(video.title) < MAXIMUM_CLICKBAIT
      })
      .map(video => {
        const quality = qualityScore({ video, channel, topic: null, feedback: feedbackFor(id) })
        return { video, score: finalScore(quality, popularityScore(video, channel, now), popularityWeight) }
      })
      .filter(({ score }) => score != null)
    const top = Math.max(...good.map(({ score }) => score))
    const [best] = good.filter(({ score }) => score >= top - CLOSE_ENOUGH)
      .sort((a, b) => seededOrder(dayKey, a.video.videoId) - seededOrder(dayKey, b.video.videoId))

    if (best) {
      picks.push({
        video: best.video,
        channelId: id,
        topic: null,
        isWildcard: false,
        isArchive: true,
        reasons: best.video.hasSources ? ['cites-sources'] : []
      })
    }
  }
  return picks
}
