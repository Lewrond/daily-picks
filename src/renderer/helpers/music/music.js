import { dayKey, seededOrder } from '../picks/day.js'
import { allocateSlots } from '../picks/slots.js'
import { CURATORS, GENRES, getGenre } from './genres.js'
import { artistFromTitle, columnAddress, genreAddress, parseArticle, parseColumn, parseReviews } from './recommendations.js'

const DAY = 24 * 60 * 60 * 1000
/** An artist with more subscribers than this is not off the beaten track. */
export const SMALL_ARTIST_SUBSCRIBERS = 25_000
const SMALL_ARTIST_VIEWS = 100_000
/** Every place is checked for something new once a week. */
const CHECK_TIME = 7 * DAY
const ARTICLES_TO_USE = 12
const ENOUGH_TO_CHOOSE_FROM = 6
const REQUESTS_PER_DAY = 150
const REQUEST_GAP = 700
const FAILURES_BEFORE_STOPPING = 4
const TRIES_PER_TRACK = 8
const SHORTEST = 60
const LONGEST = 3 * 60 * 60
const ALBUM_LENGTH = 20 * 60
const SURPRISE_SHARE = 0.2
const FEEDBACK_STEP = 0.25

export const simplify = (name) => name.toLowerCase().normalize('NFKD').replaceAll(/[^\p{L}\p{N}]/gu, '')

/**
 * @typedef {{ name: string, writer: string | null, url: string | null }} Source who recommended an artist
 * @typedef {{ videoId: string, title: string, author: string, authorId: string, lengthSeconds: number, viewCount: number | null, published: number | null }} Video
 * @typedef {{ video: Video, artist: string, album: string | null, genre: string, isSurprise: boolean, subscribers: number | null, source: Source, liked?: boolean }} Track
 * @typedef {{ limit: number, interests: { genre: string, weight: number }[], blocked: string[], withoutAlbums: boolean, withoutLive: boolean, watchedIds: Set<string> }} Wishes
 */

/**
 * @param {Video} video
 * @param {Wishes} wishes
 */
function isWanted({ videoId, title, lengthSeconds, viewCount, liveNow, isUpcoming }, { withoutAlbums, withoutLive, watchedIds }) {
  return !liveNow && !isUpcoming && lengthSeconds >= SHORTEST && lengthSeconds <= LONGEST && !watchedIds.has(videoId) &&
    !(viewCount > SMALL_ARTIST_VIEWS) &&
    !(withoutAlbums && (lengthSeconds > ALBUM_LENGTH || /full (?:album|ep)\b/i.test(title))) &&
    !(withoutLive && /\blive\b|\bsession|concert|field recording/i.test(title)) &&
    !/\b(?:cover|reaction|review|karaoke|tutorial|interview)\b/i.test(title)
}

/**
 * Finds a recommended artist's own music among search results. Being careful matters more than finding something,
 * because many artists share a name.
 * @param {Video[]} videos
 * @param {import('./recommendations.js').Recommendation} recommendation
 * @param {Wishes} wishes
 * @returns {Video | null}
 */
export function findTrack(videos, { artist, album }, wishes) {
  const wanted = simplify(artist)
  const record = simplify(album)

  const ranked = videos.filter(video => isWanted(video, wishes)).map((video) => {
    const title = simplify(video.title)
    const isOwn = simplify((video.author ?? '').replace(/ - Topic$/, '')) === wanted
    const isAboutRecord = record.length > 2 && title.includes(record)
    const isNamed = wanted.length > 2 && title.includes(wanted)
    return { video, score: isOwn ? 2 + Number(isAboutRecord) : (isNamed && isAboutRecord ? 1 : 0) }
  }).filter(({ score }) => score > 0)

  return ranked.sort((a, b) => b.score - a.score)[0]?.video ?? null
}

/**
 * Finds music by small artists that a person has recommended, a few a day.
 * @param {object} options
 * @param {{ get: (id: string) => Promise<any>, set: (doc: { _id: string }) => Promise<void> }} options.storage
 * @param {(url: string) => Promise<string>} options.fetchPage
 * @param {(curator: { name: string, url: string | null }) => Promise<Video[]>} options.fetchCurator
 * @param {(artist: string) => Promise<number | null>} options.countSubscribers null when the artist has no channel of that name
 * @param {(query: string) => Promise<Video[]>} options.searchVideos
 * @param {(videoId: string) => Promise<boolean>} options.isWatchable false when it is gone or age-restricted
 * @param {(ms: number) => Promise<void>} options.wait
 * @param {() => number} options.now
 */
export function createMusic({ storage, fetchPage, fetchCurator, countSubscribers, searchVideos, isWatchable, wait, now }) {
  const today = () => dayKey(new Date(now()))
  const read = async (id, fallback) => await storage.get(id) ?? { _id: id, ...fallback }

  function createConnection(isCancelled) {
    let failures = 0
    let hasRequested = false
    let budget = null

    return {
      hasFailed: () => failures > 0,
      canAsk: async () => {
        budget ??= await read('music-budget', { day: today(), requests: 0 })
        if (budget.day !== today()) { budget = { _id: 'music-budget', day: today(), requests: 0 } }
        return failures < FAILURES_BEFORE_STOPPING && budget.requests < REQUESTS_PER_DAY && !isCancelled()
      },
      /**
       * @template T
       * @param {() => Promise<T>} send
       * @returns {Promise<{ answer: T } | null>}
       */
      async ask(send) {
        if (!await this.canAsk()) { return null }
        if (hasRequested) { await wait(REQUEST_GAP) }
        hasRequested = true
        try {
          const answer = await send()
          failures = 0
          budget.requests++
          await storage.set({ ...budget })
          return { answer }
        } catch (error) {
          console.error('A music request failed', error)
          failures++
          return null
        }
      }
    }
  }

  /** Reads a page once and keeps what it said, trying the old copy when it cannot be read again. */
  async function remember(id, maximumAge, connection, load) {
    const saved = await storage.get(id)
    if (saved && now() - saved.fetchedAt < maximumAge) { return saved.value }

    const response = await connection.ask(load)
    if (!response) { return saved?.value ?? null }
    await storage.set({ _id: id, fetchedAt: now(), value: response.answer })
    return response.answer
  }

  /**
   * @returns {Promise<object[]>} recommendations for a genre by artists not offered before
   */
  async function gather(genre, wishes, offered, connection) {
    const isNew = ({ artist }) => !offered.artists.includes(simplify(artist))
    const found = []

    const curated = []
    for (const curator of CURATORS.filter(({ genres }) => genres.includes(genre))) {
      const videos = await remember(`music-curator:${curator.name}`, CHECK_TIME, connection, () => fetchCurator(curator))
      for (const video of videos ?? []) {
        const artist = artistFromTitle(video.title)
        if (artist && isWanted(video, wishes)) {
          curated.push({ artist, album: null, video, source: { name: curator.name, writer: null, url: `https://www.youtube.com/channel/${video.authorId}` } })
        }
      }
    }
    found.push(...curated.filter(isNew))

    const { column, page } = getGenre(genre)
    if (page) {
      const reviews = await remember(`music-genre:${page}`, CHECK_TIME, connection, async () => parseReviews(await fetchPage(genreAddress(page))))
      found.push(...(reviews ?? []).map(({ artist, album, url }) => ({
        artist, album, source: { name: 'Bandcamp Daily', writer: null, url }
      })).filter(isNew))
    }
    if (column) {
      const articles = await remember(`music-column:${column}`, CHECK_TIME, connection, async () => parseColumn(await fetchPage(columnAddress(column)), column))
      const written = []
      for (const url of (articles ?? []).slice(0, ARTICLES_TO_USE)) {
        if (written.length >= ENOUGH_TO_CHOOSE_FROM) { break }
        // An article never changes once it is out
        const article = await remember(`music-article:${url}`, Infinity, connection, async () => parseArticle(await fetchPage(url)))
        written.push(...(article?.recommendations ?? []).map(recommendation => ({
          ...recommendation, source: { name: 'Bandcamp Daily', writer: article.writer, url }
        })).filter(isNew))
      }
      found.push(...written)
    }
    return found
  }

  /** @returns {Promise<Track | null>} null when the artist is too well known, or not to be found */
  async function toTrack(recommendation, genre, isSurprise, wishes, connection) {
    const { artist, album, source } = recommendation

    const size = await connection.ask(() => countSubscribers(artist))
    if (!size || size.answer > SMALL_ARTIST_SUBSCRIBERS) { return null }

    let video = recommendation.video ?? null
    if (!video) {
      const results = await connection.ask(() => searchVideos(`${artist} ${album}`))
      video = results ? findTrack(results.answer, recommendation, wishes) : null
    }
    if (!video) { return null }

    const check = await connection.ask(() => isWatchable(video.videoId))
    if (!check?.answer) { return null }

    const { videoId, title, author, authorId, lengthSeconds, viewCount, published } = video
    return {
      // YouTube adds this to the channels it makes for artists by itself
      video: { videoId, title, author: author.replace(/ - Topic$/, ''), authorId, lengthSeconds, viewCount: viewCount ?? null, published: published ?? null },
      artist,
      album,
      genre,
      isSurprise,
      subscribers: size.answer,
      source
    }
  }

  return {
    /**
     * Today's music. It is chosen once and stays the same until 4 am.
     * @param {object} options
     * @param {Wishes} options.wishes
     * @param {(tracks: Track[]) => void} options.onChange
     * @param {() => boolean} options.isCancelled
     * @returns {Promise<'ready' | 'short' | 'offline'>}
     */
    async loadDay({ wishes, onChange, isCancelled }) {
      const day = today()
      const doc = await read(`music:${day}`, { tracks: [], ranOutAt: 0 })
      const visible = () => doc.tracks.filter(({ genre }) => !wishes.blocked.includes(genre)).slice(0, wishes.limit)
      onChange(visible())

      const missing = wishes.limit <= doc.ranOutAt ? 0 : wishes.limit - doc.tracks.length
      if (missing <= 0) { return doc.tracks.length < wishes.limit ? 'short' : 'ready' }

      const offered = await read('music-offered', { artists: [], ids: [] })
      const feedback = await read('music-feedback', { genres: {} })
      const credits = await read('music-credits', { genres: {} })
      const connection = createConnection(isCancelled)

      const interests = wishes.interests.filter(({ genre }) => getGenre(genre) && !wishes.blocked.includes(genre))
        .map(({ genre, weight }) => ({ topic: genre, weight: weight * Math.min(2, Math.max(0.25, 1 + (feedback.genres[genre] ?? 0))) }))
      const slots = allocateSlots({ limit: missing, interests, wildcardShare: SURPRISE_SHARE, credits: credits.genres })
      const others = GENRES.map(({ id }) => id).filter(id => !wishes.blocked.includes(id) && !interests.some(({ topic }) => topic === id))
        .sort((a, b) => seededOrder(day, a) - seededOrder(day, b))
      const wanted = [
        ...slots.topics.map(genre => ({ genre, isSurprise: false })),
        ...Array.from({ length: slots.wildcards }, (_, index) => others[index]
          ? { genre: others[index], isSurprise: true }
          : { genre: interests[index % interests.length].topic, isSurprise: false })
      ]

      for (const { genre, isSurprise } of wanted) {
        if (isCancelled()) { break }

        // A genre with nothing left makes way for the others that were chosen
        for (const candidate of new Set([genre, ...interests.map(({ topic }) => topic)])) {
          const recommendations = (await gather(candidate, wishes, offered, connection))
            .sort((a, b) => seededOrder(day, a.artist) - seededOrder(day, b.artist))
          let track = null

          for (const recommendation of recommendations.slice(0, TRIES_PER_TRACK)) {
            if (!await connection.canAsk()) { break }
            const attempt = await toTrack(recommendation, candidate, isSurprise && candidate === genre, wishes, connection)
            if (isCancelled()) { break }
            if (connection.hasFailed()) { continue }

            // Looked at once is enough, whether it was suitable or not
            offered.artists.push(simplify(recommendation.artist))
            await storage.set({ ...offered })
            if (attempt && !offered.ids.includes(attempt.video.videoId)) { track = attempt; break }
          }

          if (track) {
            doc.tracks.push(track)
            offered.ids.push(track.video.videoId)
            await storage.set({ ...doc })
            await storage.set({ ...offered })
            onChange(visible())
            break
          }
          if (isCancelled() || !await connection.canAsk()) { break }
        }
      }

      if (isCancelled()) { return 'ready' }
      await storage.set({ ...credits, genres: slots.credits })
      if (doc.tracks.length < wishes.limit) {
        if (connection.hasFailed()) { return 'offline' }
        doc.ranOutAt = wishes.limit
        await storage.set({ ...doc })
        return 'short'
      }
      return 'ready'
    },

    /**
     * Takes a track out of today's list. Its artist is never offered again.
     * @param {string} videoId
     * @param {boolean} isDisliked whether to offer less of the genre as well
     */
    async dismiss(videoId, isDisliked) {
      const doc = await storage.get(`music:${today()}`)
      const track = doc?.tracks.find(({ video }) => video.videoId === videoId)
      if (!track) { return }

      await storage.set({ ...doc, tracks: doc.tracks.filter(other => other !== track) })
      if (isDisliked) { await changeGenre(track.genre, -FEEDBACK_STEP) }
    },

    /**
     * @param {string} videoId
     */
    async like(videoId) {
      const doc = await storage.get(`music:${today()}`)
      const track = doc?.tracks.find(({ video }) => video.videoId === videoId)
      if (!track || track.liked) { return }

      track.liked = true
      await storage.set(doc)
      await changeGenre(track.genre, FEEDBACK_STEP)
    }
  }

  async function changeGenre(genre, change) {
    const feedback = await read('music-feedback', { genres: {} })
    feedback.genres[genre] = Math.min(1, Math.max(-0.75, (feedback.genres[genre] ?? 0) + change))
    await storage.set(feedback)
  }
}
