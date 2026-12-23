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
 * @param {(videoId: string) => Promise<boolean>} options.isWatchable false when it is gone or age-restricted
 * @param {(ms: number) => Promise<void>} options.wait
 * @param {() => number} options.now
 * @param {() => number} options.random
 */
export function createRediscover({ storage, fetchArchive, isWatchable, wait, now, random }) {
  /**
   * @template T
   * @param {T[]} items
   */
  function shuffle(items) {
    return items.map(item => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
  }

  /**
   * Calls `onFound` for each video as soon as it is known, as reading many channels takes a while.
   * @param {object} options
   * @param {{ id: string, name: string }[]} options.subscriptions
   * @param {Set<string>} options.excludedVideoIds
   * @param {number} options.count
   * @param {(video: OlderVideo) => void | Promise<void>} options.onFound
   * @param {() => boolean} options.isCancelled
   * @returns {Promise<'ready' | 'empty' | 'offline'>}
   */
  async function find({ subscriptions, excludedVideoIds, count, onFound, isCancelled }) {
    const excluded = new Set(excludedVideoIds)
    const today = dayKey(new Date(now()))
    let budget = await storage.get('rediscover-budget')
    if (budget?.day !== today) { budget = { _id: 'rediscover-budget', day: today, channels: 0 } }

    let failures = 0
    let failedChecks = 0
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

    /** Checks before showing. One that cannot be watched is struck off the saved list. */
    async function pickWatchable(archive, id) {
      while (failedChecks < FAILURES_BEFORE_STOPPING && !isCancelled()) {
        const video = pickOlderVideo({ ...archive, now: now(), excludedVideoIds: excluded, random })
        if (!video) { return null }

        if (hasRequested) { await wait(REQUEST_GAP) }
        hasRequested = true
        try {
          const canWatch = await isWatchable(video.videoId)
          failedChecks = 0
          if (canWatch) { return video }
          archive.videos = archive.videos.filter(({ videoId }) => videoId !== video.videoId)
          await storage.set({ ...archive, _id: `archive:${id}` })
        } catch (error) {
          console.error('Checking an older video failed', error)
          failedChecks++
          return null
        }
      }
      return null
    }

    let channels = shuffle(subscriptions)
    while (channels.length > 0 && found < count) {
      const useful = []
      for (const channel of channels) {
        if (found >= count || failedChecks >= FAILURES_BEFORE_STOPPING || isCancelled()) { break }

        const archive = await readArchive(channel)
        const video = archive && await pickWatchable(archive, channel.id)
        if (video && !isCancelled()) {
          excluded.add(video.videoId)
          await onFound({ ...video, authorId: channel.id, author: video.author || channel.name })
          found++
          useful.push(channel)
        }
      }
      if (isCancelled()) { break }
      // With only a few subscriptions, go round again
      channels = shuffle(useful)
    }

    if (failures + failedChecks > 0 && found < count) { return 'offline' }
    return found > 0 ? 'ready' : 'empty'
  }

  return {
    find,

    /**
     * Takes a video out of today's set for good. The next `loadDay` finds another in its place.
     * @param {string} videoId
     */
    async dismiss(videoId) {
      const today = await storage.get(`rediscover:${dayKey(new Date(now()))}`)
      if (today) {
        // It stays on the list of videos already offered, so it never comes back
        await storage.set({ ...today, videos: today.videos.filter(video => video.videoId !== videoId) })
      }
    },

    /**
     * The videos for today. They are chosen once and saved, so they stay the same until 4 am.
     * @param {object} options
     * @param {{ id: string, name: string }[]} options.subscriptions
     * @param {Set<string>} options.excludedVideoIds
     * @param {number} options.limit
     * @param {(videos: OlderVideo[]) => void} options.onChange called whenever there is more to show
     * @param {() => boolean} options.isCancelled
     * @returns {Promise<'ready' | 'empty' | 'offline'>}
     */
    async loadDay({ subscriptions, excludedVideoIds, limit, onChange, isCancelled }) {
      const id = `rediscover:${dayKey(new Date(now()))}`
      const today = await storage.get(id) ?? { _id: id, videos: [], ranOutAt: 0 }
      onChange(today.videos.slice(0, limit))

      // When nothing suitable was left last time, only a larger number is worth another look
      const missing = limit <= today.ranOutAt ? 0 : limit - today.videos.length
      if (missing <= 0) { return today.videos.length > 0 ? 'ready' : 'empty' }

      const offered = await storage.get('rediscover-offered') ?? { _id: 'rediscover-offered', ids: [] }
      const result = await find({
        subscriptions,
        excludedVideoIds: new Set([...excludedVideoIds, ...offered.ids]),
        count: missing,
        isCancelled,
        onFound: async (video) => {
          today.videos.push(video)
          offered.ids.push(video.videoId)
          await storage.set(today)
          await storage.set(offered)
          onChange(today.videos.slice(0, limit))
        }
      })

      if (!isCancelled() && result !== 'offline' && today.videos.length < limit) {
        today.ranOutAt = limit
        await storage.set(today)
      }
      return today.videos.length > 0 && result === 'empty' ? 'ready' : result
    }
  }
}
