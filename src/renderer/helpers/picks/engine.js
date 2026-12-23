import { choosePicks, isSameVideo, titleKey } from './choose.js'
import { dayKey, seededOrder } from './day.js'
import { allocateSlots } from './slots.js'
import { chooseWildcardTopics } from './topics.js'

/**
 * @typedef {import('./choose.js').Pick & { feedback?: 'more' | 'less', worth?: 'worth-it' | 'not-worth-it' }} Pick
 * @typedef {{ status: 'setup' | 'ready' | 'short' | 'stale' | 'past' | 'error', day: string, picks: Pick[] }} Result
 * @typedef {'more' | 'less' | 'never-channel' | 'worth-it' | 'not-worth-it'} FeedbackKind
 */

/**
 * @typedef {object} Context
 * @property {number} limit 0 means unlimited
 * @property {{ topic: string, weight: number }[]} interests
 * @property {string[]} blocked
 * @property {number} wildcardShare
 * @property {number} popularityWeight
 * @property {import('./score.js').Channel[]} channels
 * @property {Set<string>} subscribedIds
 * @property {Set<string>} hiddenChannelIds
 * @property {Set<string>} watchedIds
 * @property {string[]} recentTopics
 * @property {Set<string>} [pinnedIds]
 */

const DAY = 24 * 60 * 60 * 1000
const CHANNEL_CACHE_TIME = 3 * DAY
const TOPIC_REST_TIME = 60 * DAY
const RECENT_CHANNEL_DAYS = 3
const REQUEST_GAP = 700
const CHANNELS_PER_DAY = 40
const LOOKUPS_PER_DAY = 60
const LOOKUP_RETRY_TIME = 30 * DAY
/** The database does not allow a full stop, or a dollar sign at the start, in the name of a field. */
const toField = (name) => name.replaceAll('.', '\u2024').replace(/^\$/, '\uFF04')

/** Marks a channel whose YouTube id is not known yet. */
const UNKNOWN = '?'
const DETAILS_PER_DAY = 120
const UNLIMITED_BATCH = 10
const FAILURES_BEFORE_STOPPING = 3
const DETAIL_ROUNDS = 16
const CHANNEL_ROUNDS = 3
const RESERVES_TO_CHECK = 3

const FEEDBACK_STEPS = { more: 0.2, less: -0.25, 'worth-it': 0.15, 'not-worth-it': -0.15 }
const TOPIC_FEEDBACK_SHARE = 0.2

/** The parts of a video that come from its own page and are kept when its channel is read again. */
const DETAIL_FIELDS = [
  'description', 'likeCount', 'hasSources', 'hasChapters', 'hasHumanCaptions', 'isDetailed', 'isUnavailable'
]

/**
 * @param {{ viewCount: number | null }[]} videos
 */
function medianViews(videos) {
  const views = videos.map(video => video.viewCount).filter(count => count > 0).sort((a, b) => a - b)
  return views.length === 0 ? null : views[Math.floor(views.length / 2)]
}

/**
 * Notes that these were offered, so that they never are again.
 * @param {{ ids: string[], titles?: string[] }} offered
 * @param {Pick[]} picks
 */
function remember(offered, picks) {
  offered.ids.push(...picks.map(({ video }) => video.videoId))
  offered.titles = [...(offered.titles ?? []), ...picks.map(({ video }) => titleKey(video.title)).filter(Boolean)]
}

/**
 * Runs the daily picks: reads channels gently, chooses once a day, remembers the result and learns from feedback.
 * Everything it needs from the outside is passed in.
 * @param {object} options
 * @param {{ get: (id: string) => Promise<any>, set: (doc: { _id: string }) => Promise<void> }} options.storage
 * @param {(id: string) => Promise<{ videos: object[] } | null>} options.fetchChannel null when the channel is gone
 * @param {(channel: { name: string, url?: string | null }) => Promise<string | null>} options.findChannelId null when there is no such channel
 * @param {(id: string) => Promise<object | null>} options.fetchDetails null when the video cannot be watched
 * @param {(ms: number) => Promise<void>} options.wait
 * @param {() => number} options.now
 * @param {() => Context} options.getContext
 * @param {(progress: { step: 'channels' | 'videos', count: number }) => void} [options.onProgress] called while choosing
 */
export function createPicksEngine({ storage, fetchChannel, findChannelId, fetchDetails, wait, now, getContext, onProgress = () => {} }) {
  /** @type {Map<string, any>} */
  const channelDocs = new Map()
  let budget = null
  let hasRequested = false
  let requestQueue = Promise.resolve()
  let workQueue = Promise.resolve()

  const today = () => dayKey(new Date(now()))
  const read = async (id, fallback) => await storage.get(id) ?? { _id: id, ...fallback }

  /**
   * Runs jobs that change the picks one after another.
   * @template T
   * @param {() => Promise<T>} job
   * @returns {Promise<T>}
   */
  function exclusively(job) {
    const result = workQueue.then(job)
    workQueue = result.catch(() => {})
    return result
  }

  /**
   * Runs one request at a time with a pause between them, shared with the background refresh.
   * @template T
   * @param {() => Promise<T>} send
   * @returns {Promise<T>}
   */
  function request(send) {
    const result = requestQueue.then(async () => {
      if (hasRequested) { await wait(REQUEST_GAP) }
      hasRequested = true
      return await send()
    })
    requestQueue = result.catch(() => {})
    return result
  }

  async function getBudget() {
    budget ??= await read('budget', { day: today(), channels: 0, details: 0, lookups: 0 })
    if (budget.day !== today()) {
      budget = { _id: 'budget', day: today(), channels: 0, details: 0, lookups: 0 }
    }
    return budget
  }

  /** Keeps track of whether a run is getting any answers at all. */
  function createConnection(onAsk = () => {}) {
    let answers = 0
    let failures = 0
    let failuresInARow = 0

    return {
      isOffline: () => failures > 0 && answers === 0,
      shouldStop: () => failuresInARow >= FAILURES_BEFORE_STOPPING,
      /**
       * @template T
       * @param {'channels' | 'details' | 'lookups'} kind
       * @param {() => Promise<T>} send
       * @returns {Promise<{ answer: T } | null>} null when there was no answer
       */
      async ask(kind, send) {
        onAsk(kind)
        try {
          const answer = await request(send)
          answers++
          failuresInARow = 0
          const current = await getBudget()
          current[kind] = (current[kind] ?? 0) + 1
          await storage.set({ ...current })
          return { answer }
        } catch (error) {
          console.error('Daily picks request failed', error)
          failures++
          failuresInARow++
          return null
        }
      }
    }
  }

  async function getChannelDoc(id) {
    if (!channelDocs.has(id)) {
      channelDocs.set(id, await read(`channel:${id}`, { videos: [], medianViews: null, fetchedAt: 0 }))
    }
    return channelDocs.get(id)
  }

  const isFresh = (doc) => now() - doc.fetchedAt < CHANNEL_CACHE_TIME

  const getFoundIds = () => read('channel-ids', { found: {}, missing: {} })

  /**
   * Finds a channel's YouTube id the first time the channel is needed.
   * @returns {Promise<boolean>} whether the channel can be used
   */
  async function findId(channel, connection) {
    if (!channel.id.startsWith(UNKNOWN)) { return true }
    if (((await getBudget()).lookups ?? 0) >= LOOKUPS_PER_DAY) { return false }

    const response = await connection.ask('lookups', () => findChannelId({ name: channel.name, url: channel.url }))
    if (!response) { return false }

    const ids = await getFoundIds()
    if (response.answer) {
      ids.found[toField(channel.name)] = response.answer
      channel.id = response.answer
    } else {
      ids.missing[toField(channel.name)] = now()
    }
    await storage.set(ids)
    return response.answer != null
  }

  async function refreshChannel(id, connection) {
    const response = await connection.ask('channels', () => fetchChannel(id))
    if (!response) { return }

    const doc = await getChannelDoc(id)
    const known = new Map(doc.videos.map(video => [video.videoId, video]))
    const videos = (response.answer?.videos ?? []).map(video => {
      const old = known.get(video.videoId)
      const details = old ? Object.fromEntries(DETAIL_FIELDS.filter(field => field in old).map(field => [field, old[field]])) : {}

      return {
        videoId: video.videoId,
        title: video.title ?? '',
        description: video.description ?? '',
        authorId: id,
        author: video.author ?? '',
        lengthSeconds: Number(video.lengthSeconds) || 0,
        viewCount: video.viewCount ?? null,
        likeCount: null,
        published: video.published ?? null,
        hasSources: null,
        hasChapters: null,
        hasHumanCaptions: null,
        sponsorShare: null,
        liveNow: video.liveNow ?? false,
        isUpcoming: video.isUpcoming ?? false,
        ...details
      }
    })

    const updated = {
      _id: doc._id,
      videos,
      medianViews: medianViews(videos),
      subscribers: response.answer?.subscribers ?? doc.subscribers ?? null,
      fetchedAt: now()
    }
    channelDocs.set(id, updated)
    await storage.set(updated)
  }

  async function addDetails(pick, connection) {
    const response = await connection.ask('details', () => fetchDetails(pick.video.videoId))
    if (!response) { return }

    const doc = await getChannelDoc(pick.channelId)
    const video = doc.videos.find(({ videoId }) => videoId === pick.video.videoId)
    if (video) {
      Object.assign(video, response.answer ?? { isUnavailable: true }, { isDetailed: true })
      await storage.set(doc)
    }
  }

  /**
   * @param {Context} context
   * @param {{ hiddenChannels: string[] }} feedback
   */
  async function usableChannels(context, feedback) {
    const ids = await getFoundIds()
    const channels = context.channels
      .filter(({ name, id }) => !context.hiddenChannelIds.has(name) && (id || ids.found[toField(name)] || !(now() - ids.missing[toField(name)] < LOOKUP_RETRY_TIME)))
      .map(channel => ({ ...channel, id: channel.id ?? ids.found[toField(channel.name)] ?? UNKNOWN + channel.name }))

    return channels.filter(({ id, topics }) => {
      return !context.subscribedIds.has(id) && !context.hiddenChannelIds.has(id) &&
        !feedback.hiddenChannels.includes(id) && !topics.some(topic => context.blocked.includes(topic))
    })
  }

  /**
   * Makes sure each topic has enough channels to choose from.
   * @param {string[]} topics
   * @param {number} perTopic
   * @param {import('./score.js').Channel[]} channels
   * @param {ReturnType<typeof createConnection>} connection
   * @param {string} day
   */
  async function readChannelsFor(topics, perTopic, channels, connection, day) {
    for (const topic of new Set(topics)) {
      const matching = channels.filter(channel => channel.topics.includes(topic))
        .sort((a, b) => seededOrder(day, a.id) - seededOrder(day, b.id))
      const docs = new Map()
      for (const { id } of matching) { docs.set(id, await getChannelDoc(id)) }

      const wanted = Math.max(perTopic, topics.filter(other => other === topic).length * 2)
      let ready = matching.filter(({ id }) => isFresh(docs.get(id))).length

      for (const channel of matching) {
        if (ready >= wanted || connection.shouldStop() || (await getBudget()).channels >= CHANNELS_PER_DAY) { break }
        if (isFresh(docs.get(channel.id))) { continue }
        if (!await findId(channel, connection)) { continue }
        if (!isFresh(await getChannelDoc(channel.id))) { await refreshChannel(channel.id, connection) }
        ready++
      }
    }
  }

  /**
   * Chooses `count` more picks for a day and saves them.
   * @returns {Promise<boolean>} false when there was no connection
   */
  async function addPicks(dayDoc, count, context) {
    const day = dayDoc._id.slice('day:'.length)
    const feedback = await getFeedback()
    const offered = await read('offered', { ids: [] })
    const credits = await read('credits', { topics: {} })
    const recent = await read('recent', { channels: {} })
    const usage = await read('usage', { topics: {} })

    const asked = { channels: 0, details: 0, lookups: 0 }
    const connection = createConnection((kind) => {
      asked[kind]++
      if (kind !== 'lookups') { onProgress({ step: kind === 'details' ? 'videos' : 'channels', count: asked[kind] }) }
    })
    const checkedVideoIds = new Set()
    const channels = await usableChannels(context, feedback)
    const slots = allocateSlots({
      limit: count, interests: context.interests, wildcardShare: context.wildcardShare, credits: credits.topics
    })

    const wildcardOptions = chooseWildcardTopics({
      count: slots.wildcards === 0 ? 0 : slots.wildcards + 1,
      interests: context.interests.map(({ topic }) => topic),
      recent: context.recentTopics,
      blocked: context.blocked,
      resting: Object.keys(feedback.resting).filter(topic => feedback.resting[topic] > now()),
      lastUsed: usage.topics,
      available: [...new Set(channels.filter(({ tier }) => tier !== 'listed').flatMap(({ topics }) => topics))]
        .sort((a, b) => seededOrder(day, a) - seededOrder(day, b))
    })

    const fallbackTopics = context.interests.map(({ topic }) => topic)
      .sort((a, b) => slots.credits[b] - slots.credits[a])
    const excludedVideoIds = new Set([...context.watchedIds, ...(context.pinnedIds ?? []), ...offered.ids])
    const usedToday = context.limit > 0 ? dayDoc.picks.map(({ channelId }) => channelId) : []
    const recentChannelIds = new Set(Object.keys(recent.channels).filter(id => {
      return Date.parse(day) - Date.parse(recent.channels[id]) <= RECENT_CHANNEL_DAYS * DAY
    }))

    // One that could not be checked may be age-restricted or gone, so it is never offered
    const choose = async (isCheckedOnly = false) => {
      const candidates = []
      for (const channel of channels) {
        // Subscriptions can only be recognised once the id is known
        if (context.subscribedIds.has(channel.id)) { continue }
        const doc = await getChannelDoc(channel.id)
        for (const video of doc.videos) {
          if (!video.isUnavailable && (video.isDetailed || !isCheckedOnly)) {
            candidates.push({ video, channel: { ...channel, medianViews: doc.medianViews, subscribers: doc.subscribers ?? channel.subscribers ?? null } })
          }
        }
      }

      const hasSomething = (topic) => candidates.some(({ video, channel }) => {
        return channel.tier !== 'listed' && channel.topics.includes(topic) && !excludedVideoIds.has(video.videoId)
      })
      const wildcardTopics = wildcardOptions.filter(hasSomething).slice(0, slots.wildcards)
      const missing = slots.wildcards - wildcardTopics.length

      return choosePicks({
        dayKey: day,
        now: now(),
        candidates,
        // A wildcard nobody can fill goes to the interest that is owed most
        topicSlots: [...slots.topics, ...Array(missing).fill(fallbackTopics[0])],
        wildcardTopics,
        fallbackTopics,
        blocked: context.blocked,
        excludedVideoIds,
        excludedTitles: new Set([...(offered.titles ?? []), ...dayDoc.picks.map(({ video }) => titleKey(video.title))].filter(Boolean)),
        subscribedIds: context.subscribedIds,
        hiddenChannelIds: new Set([...context.hiddenChannelIds, ...feedback.hiddenChannels, ...usedToday]),
        recentChannelIds,
        checkedVideoIds,
        feedbackFor: (channelId, topic) => {
          return Math.min(1, Math.max(0, 0.5 + (feedback.channels[channelId] ?? 0) + (feedback.topics[topic] ?? 0)))
        },
        popularityWeight: context.popularityWeight
      })
    }

    let result
    let perTopic = 3
    for (let round = 0; round < CHANNEL_ROUNDS; round++, perTopic *= 3) {
      await readChannelsFor(slots.topics, perTopic, channels, connection, day)
      await readChannelsFor(wildcardOptions, perTopic, channels.filter(({ tier }) => tier !== 'listed'), connection, day)
      if (connection.isOffline()) { return false }
      result = await choose()
      if (!result.short) { break }
    }

    for (let round = 0; round < DETAIL_ROUNDS; round++) {
      const toCheck = [...result.picks, ...(round === 0 ? result.reserves.slice(0, RESERVES_TO_CHECK) : [])]
        .filter(({ video }) => !video.isDetailed)
      if (toCheck.length === 0) { break }

      for (const pick of toCheck) {
        if (connection.shouldStop() || (await getBudget()).details >= DETAILS_PER_DAY) { break }
        await addDetails(pick, connection)
        checkedVideoIds.add(pick.video.videoId)
      }
      if (connection.isOffline()) { return false }
      result = await choose()
      if (connection.shouldStop() || (await getBudget()).details >= DETAILS_PER_DAY) { break }
    }

    const isChecked = ({ video }) => video.isDetailed === true
    if (!result.picks.every(isChecked)) { result = await choose(true) }
    if (result.picks.length === 0 && connection.shouldStop()) { return false }

    dayDoc.picks.push(...result.picks)
    dayDoc.reserves.push(...result.reserves.filter(isChecked))
    // A day cut off by a lost connection is finished on the next visit
    dayDoc.isShort = result.short && !connection.shouldStop()
    dayDoc.requested = context.limit

    for (const { channelId, topic } of result.picks) {
      recent.channels[channelId] = day
      usage.topics[topic] = day
    }
    remember(offered, result.picks)

    await storage.set({ ...credits, topics: slots.credits })
    await storage.set(recent)
    await storage.set(usage)
    await storage.set(offered)
    await storage.set(dayDoc)
    await storage.set({ _id: 'latest', day })
    return true
  }

  function getFeedback() {
    return read('feedback', { channels: {}, topics: {}, resting: {}, hiddenChannels: [] })
  }

  /**
   * @returns {Result}
   */
  function show(dayDoc, context, status) {
    const visible = dayDoc.picks.filter(({ topic, video }, index) => {
      return !context.blocked.includes(topic) && !dayDoc.picks.slice(0, index).some(other => isSameVideo(other.video, video))
    })
    const isShort = dayDoc.isShort && (context.limit === 0 || dayDoc.picks.length < context.limit)

    return {
      status: status ?? (isShort ? 'short' : 'ready'),
      day: dayDoc._id.slice('day:'.length),
      // Earlier days are shown as they were, whatever the number is now
      picks: context.limit === 0 || dayDoc._id !== `day:${today()}` ? visible : visible.slice(0, context.limit)
    }
  }

  async function showLatest(context) {
    const latest = await storage.get('latest')
    const dayDoc = latest && await storage.get(`day:${latest.day}`)

    return dayDoc ? show(dayDoc, context, 'stale') : { status: 'error', day: today(), picks: [] }
  }

  /**
   * @param {boolean} wantsMore
   * @returns {Promise<Result>}
   */
  async function load(wantsMore) {
    const context = getContext()
    const day = today()
    if (context.interests.length === 0) { return { status: 'setup', day, picks: [] } }

    const dayDoc = await read(`day:${day}`, { picks: [], reserves: [], isShort: false, requested: null })
    const isUnlimited = context.limit === 0
    let missing = isUnlimited ? (wantsMore || dayDoc.picks.length === 0 ? UNLIMITED_BATCH : 0) : context.limit - dayDoc.picks.length

    // Nothing good was left last time, so only a larger number is worth another look
    if (dayDoc.isShort && (dayDoc.requested === 0 || (!isUnlimited && context.limit <= dayDoc.requested))) { missing = 0 }

    if (missing > 0 && !await addPicks(dayDoc, missing, context)) {
      return dayDoc.picks.length > 0 ? show(dayDoc, context, 'stale') : showLatest(context)
    }
    return show(dayDoc, context)
  }

  /** Puts a reserve in a pick's place, or removes the pick when there is none. */
  async function replacePick(dayDoc, index, feedback) {
    const offered = await read('offered', { ids: [] })
    const old = dayDoc.picks[index]
    const usable = dayDoc.reserves.filter(({ video, channelId }) => {
      return !offered.ids.includes(video.videoId) && !feedback.hiddenChannels.includes(channelId) &&
        !(offered.titles ?? []).includes(titleKey(video.title)) &&
        channelId !== old.channelId && !dayDoc.picks.some(pick => pick.channelId === channelId)
    })
    const replacement = usable.find(({ topic }) => topic === old.topic) ??
      usable.find(({ isWildcard }) => isWildcard === old.isWildcard) ?? usable[0]

    dayDoc.picks.splice(index, 1, ...(replacement ? [replacement] : []))
    if (replacement) {
      remember(offered, [replacement])
      await storage.set(offered)
    } else {
      dayDoc.isShort = true
    }
  }

  /**
   * Changes one pick of a given day, which may be yesterday's if it is still on screen.
   * @param {string} day
   * @param {string} videoId
   * @param {(dayDoc: any, index: number) => Promise<void>} change
   */
  async function changePick(day, videoId, change) {
    const context = getContext()
    const dayDoc = await read(`day:${day}`, { picks: [], reserves: [], isShort: false, requested: null })
    const index = dayDoc.picks.findIndex(({ video }) => video.videoId === videoId)

    if (index !== -1) {
      await change(dayDoc, index)
      await storage.set(dayDoc)
    }
    return show(dayDoc, context)
  }

  return {
    /** Today's picks. Choosing happens once a day; later calls return what was saved. */
    loadToday: () => exclusively(() => load(false)),

    /**
     * Today's picks if they were already chosen, for pages other than the picks page.
     * @returns {Promise<Result | null>}
     */
    async loadSaved() {
      const dayDoc = await storage.get(`day:${today()}`)
      return dayDoc ? show(dayDoc, getContext()) : null
    },

    /**
     * @param {string} day
     * @returns {Promise<Result | null>} null when nothing was chosen that day
     */
    async loadDay(day) {
      const dayDoc = await storage.get(`day:${day}`)
      return dayDoc?.picks.length > 0 ? show(dayDoc, getContext(), 'past') : null
    },

    /**
     * How many picks each of these days has. Days without any are left out.
     * @param {string[]} days
     * @returns {Promise<Record<string, number>>}
     */
    async countPicks(days) {
      const docs = await Promise.all(days.map(day => storage.get(`day:${day}`)))
      return Object.fromEntries(docs.flatMap((doc, index) => doc?.picks.length > 0 ? [[days[index], doc.picks.length]] : []))
    },

    /** The next batch, when the daily number is unlimited. */
    loadMore: () => exclusively(() => load(true)),

    /** Reads the channels that have waited longest, so later days have more to choose from. */
    async refreshInBackground() {
      const context = getContext()
      const connection = createConnection()
      const waiting = []
      for (const channel of await usableChannels(context, await getFeedback())) {
        const { fetchedAt } = await getChannelDoc(channel.id)
        if (!isFresh({ fetchedAt })) { waiting.push({ channel, fetchedAt }) }
      }

      for (const { channel } of waiting.sort((a, b) => a.fetchedAt - b.fetchedAt)) {
        if (connection.shouldStop() || (await getBudget()).channels >= CHANNELS_PER_DAY) { break }
        if (!await findId(channel, connection)) { continue }
        const { id } = channel
        if (!isFresh(await getChannelDoc(id))) { await refreshChannel(id, connection) }
      }
    },

    /**
     * @param {{ day: string, videoId: string, kind: FeedbackKind }} options
     * @returns {Promise<Result>}
     */
    sendFeedback: ({ day, videoId, kind }) => exclusively(() => changePick(day, videoId, async (dayDoc, index) => {
      const pick = dayDoc.picks[index]
      const feedback = await getFeedback()

      if (kind === 'never-channel') {
        feedback.hiddenChannels.push(pick.channelId)
        await storage.set(feedback)
        await replacePick(dayDoc, index, feedback)
        return
      }

      const field = kind === 'more' || kind === 'less' ? 'feedback' : 'worth'
      const previous = pick[field]
      if (previous === kind) { return }

      // Not caring for a wildcard says something about the topic, not about the channel
      const step = (value) => value == null || (pick.isWildcard && value === 'less') ? 0 : FEEDBACK_STEPS[value]
      const change = step(kind) - step(previous)

      if (change !== 0) {
        feedback.channels[pick.channelId] = (feedback.channels[pick.channelId] ?? 0) + change
        feedback.topics[pick.topic] = (feedback.topics[pick.topic] ?? 0) + change * TOPIC_FEEDBACK_SHARE
      }
      if (pick.isWildcard && field === 'feedback') {
        if (kind === 'less') {
          feedback.resting[pick.topic] = now() + TOPIC_REST_TIME
        } else {
          delete feedback.resting[pick.topic]
        }
      }

      pick[field] = kind
      await storage.set(feedback)
    })),

    /**
     * Replaces a pick that can no longer be watched.
     * @param {{ day: string, videoId: string }} options
     * @returns {Promise<Result>}
     */
    reportUnavailable: ({ day, videoId }) => exclusively(() => changePick(day, videoId, async (dayDoc, index) => {
      await replacePick(dayDoc, index, await getFeedback())
    }))
  }
}
