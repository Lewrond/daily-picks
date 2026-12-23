import { ref, shallowRef } from 'vue'

import store from '../store/index'

import { DBPicksHandlers } from '../../datastores/handlers/index'
import { getLocalChannelArchive, getLocalVideoDetails } from '../helpers/api/local'
import { parseList } from '../helpers/picks/context'
import { withTimeLimit } from '../helpers/time-limit'
import { createRediscover } from '../helpers/picks/rediscover'

/** @type {import('vue').ShallowRef<import('../helpers/picks/rediscover').OlderVideo[]>} */
const videos = shallowRef([])
/** @type {import('vue').Ref<'loading' | 'ready' | 'empty' | 'offline'>} */
const status = ref('loading')
let run = 0
let working = Promise.resolve()

const rediscover = createRediscover({
  storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
  fetchArchive: withTimeLimit(getLocalChannelArchive),
  isWatchable: withTimeLimit(async id => await getLocalVideoDetails(id) !== null),
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: Date.now,
  random: Math.random
})

/** Shows today's videos, looking for more only when the day's number is not complete yet. */
async function load() {
  const thisRun = ++run
  const isCancelled = () => thisRun !== run
  status.value = 'loading'
  const removed = parseList(store.getters.getRediscoverRemovedChannels)

  const search = rediscover.loadDay({
    subscriptions: (store.getters.getProfileList[0]?.subscriptions ?? []).filter(({ id }) => !removed.includes(id)),
    excludedVideoIds: new Set(Object.keys(store.getters.getHistoryCacheById)),
    limit: store.getters.getRediscoverDailyLimit,
    onChange: (list) => { if (!isCancelled()) { videos.value = list } },
    isCancelled
  })
  working = search.then(() => {}, () => {})
  const result = await search
  if (!isCancelled()) { status.value = result }
}

/** Stops reading channels. What was found is saved, and the next visit carries on. */
function stop() {
  run++
}

/**
 * Puts another video in this one's place, for good.
 * @param {string} videoId
 */
async function dismiss(videoId) {
  // Stops a search that is still saving to the same set
  stop()
  await working
  await rediscover.dismiss(videoId)
  await load()
}

/**
 * Leaves a channel out of this page. It stays in the subscriptions.
 * @param {string} channelId
 */
async function removeChannel(channelId) {
  const removed = parseList(store.getters.getRediscoverRemovedChannels)
  await store.dispatch('updateRediscoverRemovedChannels', JSON.stringify([...removed, channelId]))
}

export function useRediscover() {
  return { videos, status, load, stop, dismiss, removeChannel }
}
