import { computed, ref, shallowRef } from 'vue'

import store from '../store/index'

import { DBPicksHandlers } from '../../datastores/handlers/index'
import { countLocalSubscribers, findLocalChannelId, getLocalChannelVideos, searchLocalVideos } from '../helpers/api/local'
import { getGenre } from '../helpers/music/genres'
import { createMusic } from '../helpers/music/music'
import { parseList } from '../helpers/picks/context'

const PAGE_TIME = 15_000

const music = createMusic({
  storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
  fetchPage: async (url) => {
    const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(PAGE_TIME) })
    if (!response.ok) { throw new Error(`${url} answered ${response.status}`) }
    return await response.text()
  },
  fetchCurator: async (curator) => {
    const id = await findLocalChannelId(curator)
    const channel = id ? await getLocalChannelVideos(id) : null
    return (channel?.videos ?? []).map(video => ({ ...video, authorId: id, author: video.author || channel.name, lengthSeconds: Number(video.lengthSeconds) || 0 }))
  },
  countSubscribers: countLocalSubscribers,
  searchVideos: searchLocalVideos,
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: Date.now
})

/** @type {import('vue').ShallowRef<import('../helpers/music/music').Track[]>} */
const tracks = shallowRef([])
/** @type {import('vue').Ref<'loading' | 'ready' | 'short' | 'offline'>} */
const status = ref('loading')
let run = 0
let working = Promise.resolve()

/** @returns {import('../helpers/music/music').Wishes} */
function getWishes() {
  return {
    limit: store.getters.getMusicDailyLimit,
    interests: parseList(store.getters.getMusicInterests),
    blocked: parseList(store.getters.getMusicBlockedGenres),
    withoutAlbums: store.getters.getMusicWithoutAlbums,
    withoutLive: store.getters.getMusicWithoutLive,
    watchedIds: new Set(Object.keys(store.getters.getHistoryCacheById))
  }
}

async function load() {
  const thisRun = ++run
  const isCancelled = () => thisRun !== run
  status.value = 'loading'

  // Two searches at once would overwrite each other's list
  await working
  if (isCancelled()) { return }

  const search = music.loadDay({ wishes: getWishes(), onChange: (list) => { if (!isCancelled()) { tracks.value = list } }, isCancelled })
  working = search.then(() => {}, () => {})
  const result = await search
  if (!isCancelled()) { status.value = result }
}

/** Stops looking. What was found is saved, and the next visit carries on. */
function stop() {
  run++
}

/**
 * @param {string} videoId
 * @param {boolean} isDisliked
 */
async function dismiss(videoId, isDisliked) {
  stop()
  await working
  await music.dismiss(videoId, isDisliked)
  await load()
}

/**
 * @param {string} videoId
 */
async function like(videoId) {
  tracks.value = tracks.value.map(track => track.video.videoId === videoId ? { ...track, liked: true } : track)
  await working
  await music.like(videoId)
}

export function useMusic() {
  return { tracks, status, load, stop, dismiss, like }
}

/** Reads and changes the music settings, keeping chosen and excluded genres from contradicting each other. */
export function useMusicSettings() {
  /** @type {import('vue').ComputedRef<{ genre: string, weight: number }[]>} */
  const interests = computed(() => parseList(store.getters.getMusicInterests).filter(({ genre }) => getGenre(genre)))

  /** @type {import('vue').ComputedRef<string[]>} */
  const blocked = computed(() => parseList(store.getters.getMusicBlockedGenres))

  /**
   * @param {string} genre
   * @param {-1 | 0 | 1 | 2} weight -1 is never
   */
  function setGenre(genre, weight) {
    const others = interests.value.filter(interest => interest.genre !== genre)
    const otherBlocked = blocked.value.filter(other => other !== genre)
    store.dispatch('updateMusicInterests', JSON.stringify(weight > 0 ? [...others, { genre, weight }] : others))
    store.dispatch('updateMusicBlockedGenres', JSON.stringify(weight === -1 ? [...otherBlocked, genre] : otherBlocked))
  }

  /**
   * @param {string} genre
   * @returns {-1 | 0 | 1 | 2}
   */
  function weightOf(genre) {
    if (blocked.value.includes(genre)) { return -1 }
    return interests.value.find(interest => interest.genre === genre)?.weight ?? 0
  }

  return { interests, blocked, setGenre, weightOf }
}
