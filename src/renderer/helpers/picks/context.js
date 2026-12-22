import { getTopic } from './topics.js'

const FAMILIAR_TIME = 30 * 24 * 60 * 60 * 1000
const DEFAULT_LIMIT = 5
const MAXIMUM_ARCHIVE_PICKS = 3

/**
 * @param {string} json
 * @returns {any[]}
 */
export function parseList(json) {
  try {
    const value = JSON.parse(json)
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

/**
 * Turns saved settings and history into what the picks engine needs.
 * @param {object} options
 * @param {number} options.now
 * @param {import('./score.js').Channel[]} options.channels
 * @param {Set<string>} options.subscribedIds
 * @param {{ id: string, name: string }[]} [options.subscriptions]
 * @param {{ videoId: string, authorId: string, timeWatched: number }[]} options.history
 * @param {Record<string, any>} options.settings
 * @returns {import('./engine.js').Context}
 */
export function buildContext({ now, channels, subscribedIds, subscriptions = [], history, settings }) {
  const blocked = parseList(settings.picksBlockedTopics).filter(getTopic)
  const limit = Math.round(Number(settings.picksDailyLimit))
  const recentAuthors = new Set(history.filter(({ timeWatched }) => now - timeWatched < FAMILIAR_TIME).map(({ authorId }) => authorId))

  return {
    limit: Number.isNaN(limit) ? DEFAULT_LIMIT : (limit === 0 ? 0 : Math.max(1, limit)),
    interests: parseList(settings.picksInterests)
      .filter(({ topic }) => getTopic(topic) && !blocked.includes(topic))
      .map(({ topic, weight }) => ({ topic, weight: weight === 2 ? 2 : 1 })),
    blocked,
    wildcardShare: Number(settings.picksWildcardShare) || 0,
    popularityWeight: Number(settings.picksPopularityWeight) || 0,
    channels,
    subscribedIds,
    subscriptions: subscriptions.map(({ id, name }) => ({ id, name })),
    archivePicks: Math.min(MAXIMUM_ARCHIVE_PICKS, Math.max(0, Math.round(Number(settings.picksFromArchive)) || 0)),
    hiddenChannelIds: new Set([
      ...parseList(settings.channelsHidden).map(({ name }) => name),
      ...parseList(settings.picksRemovedChannels)
    ]),
    watchedIds: new Set(history.map(({ videoId }) => videoId)),
    recentTopics: [...new Set(channels.filter(({ id }) => recentAuthors.has(id)).flatMap(({ topics }) => topics))]
  }
}
