import { dayKey } from './day.js'
import { topicsOf } from './match.js'
import { clickbaitScore } from './score.js'

const DAY = 24 * 60 * 60 * 1000
const CHECK_TIME = 7 * DAY
const RETRY_TIME = DAY
const LOOKUPS_PER_DAY = 40
const REQUEST_GAP = 700
const FAILURES_BEFORE_STOPPING = 3
/** The first few are what an article is about. The rest are asides. */
const MENTIONS_PER_ARTICLE = 3
const ENOUGH_VIDEOS = 5
const MAXIMUM_CLICKBAIT = 0.3
const MAXIMUM_CLICKBAIT_SHARE = 0.25
const REMEMBERED_MENTIONS = 3000
/** What YouTube calls them. Music has a page of its own here. */
const UNWANTED_CATEGORIES = new Set(['Gaming', 'News & Politics', 'Sports', 'Comedy', 'Music'])
const PROMOTION = /\b(?:trailer|teaser|official (?:clip|video|music video))\b/i

const simplify = (name) => name.toLowerCase().normalize('NFKD').replaceAll(/[^\p{L}\p{N}]/gu, '')

/**
 * @typedef {import('./score.js').Channel & { source: { name: string, url: string | null } }} FoundChannel
 */

/**
 * @param {{ name: string, videos: { title: string, description?: string }[] }} channel
 * @returns {string[]} what it is about, or nothing when it is not suitable
 */
function judge(channel) {
  const { videos } = channel
  const share = (test) => videos.filter(test).length / videos.length

  if (videos.length < ENOUGH_VIDEOS ||
    share(({ title }) => clickbaitScore(title) >= MAXIMUM_CLICKBAIT) > MAXIMUM_CLICKBAIT_SHARE ||
    share(({ title }) => PROMOTION.test(title)) > MAXIMUM_CLICKBAIT_SHARE) { return [] }
  return topicsOf(channel)
}

/**
 * Adds channels to choose from by reading, once a week, what people recommend on a few sites.
 * @param {object} options
 * @param {{ get: (id: string) => Promise<any>, set: (doc: { _id: string }) => Promise<void> }} options.storage
 * @param {import('./sources.js').Source[]} options.sources
 * @param {(url: string) => Promise<string>} options.fetchPage
 * @param {(videoId: string) => Promise<{ channelId: string, category: string | null } | null>} options.fetchOrigin null when the video cannot be watched
 * @param {(url: string) => Promise<string | null>} options.findChannel
 * @param {(id: string) => Promise<{ name: string, videos: object[] } | null>} options.fetchChannel
 * @param {(ms: number) => Promise<void>} options.wait
 * @param {() => number} options.now
 */
export function createFinds({ storage, sources, fetchPage, fetchOrigin, findChannel, fetchChannel, wait, now }) {
  const read = async () => await storage.get('finds') ?? { _id: 'finds', nextCheck: {}, seen: [], waiting: [], channels: [], day: null, lookups: 0 }

  // Kept apart, because a check that is still running saves the other document again and again
  const readAcknowledged = async () => await storage.get('finds-read') ?? { _id: 'finds-read', ids: [] }

  /** Puts what is new on the sites that are due at the end of the list to look at. */
  async function readSources(finds) {
    const lists = []
    for (const { name, read: readSource } of sources) {
      if (now() < (finds.nextCheck[name] ?? 0)) { continue }

      try {
        const mentions = (await readSource(fetchPage)).flatMap(({ url, mentions }) => {
          return mentions.slice(0, MENTIONS_PER_ARTICLE).map(mention => ({ ...mention, source: { name, url } }))
        })
        lists.push(mentions)
        finds.nextCheck[name] = now() + CHECK_TIME
      } catch (error) {
        console.error(`Could not read recommendations from ${name}`, error)
        finds.nextCheck[name] = now() + RETRY_TIME
      }
    }

    // One from each site at a time, so that a busy site does not crowd out the others
    const seen = new Set(finds.seen)
    for (let index = 0; index < Math.max(0, ...lists.map(({ length }) => length)); index++) {
      for (const mention of lists.map(list => list[index]).filter(Boolean)) {
        const key = mention.video ?? mention.channel
        if (!seen.has(key)) {
          seen.add(key)
          finds.waiting.push(mention)
        }
      }
    }
    finds.seen = [...seen].slice(-REMEMBERED_MENTIONS)
    await storage.set(finds)
  }

  /**
   * @returns {Promise<FoundChannel | null>} null when the channel is known already or not suitable
   */
  async function lookUp({ video, channel: address, source }, isKnown) {
    let id
    if (video) {
      const origin = await fetchOrigin(video)
      if (!origin || UNWANTED_CATEGORIES.has(origin.category)) { return null }
      id = origin.channelId
    } else {
      id = await findChannel(address)
    }
    if (!id || isKnown({ id })) { return null }

    await wait(REQUEST_GAP)
    const channel = await fetchChannel(id)
    if (!channel?.name || isKnown({ name: channel.name })) { return null }

    const topics = judge(channel)
    return topics.length === 0 ? null : { id, name: channel.name, topics, reason: '', tier: 'listed', beginnerFriendly: false, source }
  }

  return {
    /** @returns {Promise<FoundChannel[]>} */
    list: async () => (await read()).channels,

    /** @returns {Promise<FoundChannel[]>} channels added since the last `markRead` */
    async listNew() {
      const { ids } = await readAcknowledged()
      return (await read()).channels.filter(({ id }) => !ids.includes(id))
    },

    /** @param {string[]} ids */
    async markRead(ids) {
      const acknowledged = await readAcknowledged()
      await storage.set({ ...acknowledged, ids: [...new Set([...acknowledged.ids, ...ids])] })
    },

    /**
     * Does nothing when every site was read in the last week and nothing is left to look at.
     * @param {{ id: string | null, name: string }[]} known channels to choose from already
     */
    async check(known) {
      const finds = await read()
      await readSources(finds)

      const today = dayKey(new Date(now()))
      if (finds.day !== today) { Object.assign(finds, { day: today, lookups: 0 }) }

      const ids = new Set([...known, ...finds.channels].map(({ id }) => id).filter(Boolean))
      const names = new Set([...known, ...finds.channels].map(({ name }) => simplify(name)))
      const isKnown = ({ id, name }) => ids.has(id) || (name != null && names.has(simplify(name)))

      let failures = 0
      while (finds.waiting.length > 0 && finds.lookups < LOOKUPS_PER_DAY && failures < FAILURES_BEFORE_STOPPING) {
        const [mention, ...rest] = finds.waiting
        try {
          const found = await lookUp(mention, isKnown)
          failures = 0
          finds.lookups++
          finds.waiting = rest
          if (found) {
            finds.channels.push(found)
            ids.add(found.id)
            names.add(simplify(found.name))
          }
        } catch (error) {
          console.error('Could not look up a recommended channel', error)
          failures++
          // It goes to the back, so that one that never works cannot hold up the others
          finds.waiting = (mention.failures ?? 0) + 1 < FAILURES_BEFORE_STOPPING ? [...rest, { ...mention, failures: (mention.failures ?? 0) + 1 }] : rest
        }
        await storage.set(finds)
        await wait(REQUEST_GAP)
      }
    }
  }
}
