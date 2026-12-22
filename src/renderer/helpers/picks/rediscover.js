import { dayKey } from './day.js'

const DAY = 24 * 60 * 60 * 1000
const YEAR = 365 * DAY
const SHORT_SECONDS = 60
/** Below this share of a channel's usual views, a video did really poorly. */
const POOR_SHARE = 0.2
const CACHE_TIME = 30 * DAY
const CHANNELS_PER_DAY = 40
const REQUEST_GAP = 700
const FAILURES_BEFORE_STOPPING = 3

/**
 * @typedef {{ videoId: string, title: string, author: string, authorId: string, lengthSeconds: number, viewCount: number | null, published: number }} OlderVideo
 */

/**
 * Picks any older video at random, apart from ones that did really poorly for their channel.
 * @param {object} options
 * @param {object[]} options.videos
 * @param {number | null} options.typicalViews
 * @param {number} options.now
 * @param {Set<string>} options.excludedVideoIds
 * @param {() => number} options.random
 */
export function pickOlderVideo({ videos, typicalViews, now, excludedVideoIds, random }) {
  const suitable = videos.filter(({ videoId, published, lengthSeconds, viewCount, liveNow, isUpcoming }) => {
    return published != null && now - published > YEAR && lengthSeconds > SHORT_SECONDS && !liveNow && !isUpcoming &&
      !excludedVideoIds.has(videoId) && !(typicalViews && viewCount != null && viewCount < typicalViews * POOR_SHARE)
  })
  return suitable[Math.floor(random() * suitable.length)] ?? null
}

/**
 * Finds older videos from someone's subscriptions. It has nothing to do with the daily picks or their number.
 * @param {object} options
 * @param {{ get: (id: string) => Promise<any>, set: (doc: { _id: string }) => Promise<void> }} options.storage
 * @param {(id: string) => Promise<{ videos: object[], typicalViews: number | null } | null>} options.fetchArchive
 * @param {(ms: number) => Promise<void>} options.wait
 * @param {() => number} options.now
 * @param {() => number} options.random
 */
export function createRediscover({ storage, fetchArchive, wait, now, random }) {
  /**
   * @template T
   * @param {T[]} items
   */
  function shuffle(items) {
    return items.map(item => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
  }

  return {
    /**
     * Calls `onFound` for each video as soon as it is known, as reading many channels takes a while.
     * @param {object} options
     * @param {{ id: string, name: string }[]} options.subscriptions
     * @param {Set<string>} options.excludedVideoIds
     * @param {number} options.count
     * @param {(video: OlderVideo) => void} options.onFound
     * @param {() => boolean} options.isCancelled
     * @returns {Promise<'ready' | 'empty' | 'offline'>}
     */
    async find({ subscriptions, excludedVideoIds, count, onFound, isCancelled }) {
      const excluded = new Set(excludedVideoIds)
      const today = dayKey(new Date(now()))
      let budget = await storage.get('rediscover-budget')
      if (budget?.day !== today) { budget = { _id: 'rediscover-budget', day: today, channels: 0 } }

      let failures = 0
      let hasRequested = false
      let found = 0

      async function readArchive({ id }) {
        const saved = await storage.get(`archive:${id}`)
        if (saved && now() - saved.fetchedAt < CACHE_TIME) { return saved }
        if (failures >= FAILURES_BEFORE_STOPPING || budget.channels >= CHANNELS_PER_DAY) { return saved ?? null }

        if (hasRequested) { await wait(REQUEST_GAP) }
        hasRequested = true
        try {
          const answer = await fetchArchive(id)
          failures = 0
          budget.channels++
          await storage.set({ ...budget })

          const doc = {
            _id: `archive:${id}`,
            fetchedAt: now(),
            typicalViews: answer?.typicalViews ?? null,
            videos: (answer?.videos ?? []).map(({ videoId, title, author, lengthSeconds, viewCount, published, liveNow, isUpcoming }) => ({
              videoId, title, author, lengthSeconds: Number(lengthSeconds) || 0, viewCount: viewCount ?? null, published: published ?? null, liveNow, isUpcoming
            }))
          }
          await storage.set(doc)
          return doc
        } catch (error) {
          console.error('Reading older videos failed', error)
          failures++
          return saved ?? null
        }
      }

      let channels = shuffle(subscriptions)
      while (channels.length > 0 && found < count) {
        const useful = []
        for (const channel of channels) {
          if (found >= count || isCancelled()) { break }

          const archive = await readArchive(channel)
          const video = archive && pickOlderVideo({ ...archive, now: now(), excludedVideoIds: excluded, random })
          if (video && !isCancelled()) {
            excluded.add(video.videoId)
            onFound({ ...video, authorId: channel.id, author: video.author || channel.name })
            found++
            useful.push(channel)
          }
        }
        if (isCancelled()) { break }
        // With only a few subscriptions, go round again
        channels = shuffle(useful)
      }

      if (found > 0) { return 'ready' }
      return failures > 0 ? 'offline' : 'empty'
    }
  }
}
