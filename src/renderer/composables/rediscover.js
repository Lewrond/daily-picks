import { ref, shallowRef } from 'vue'

import store from '../store/index'

import { DBPicksHandlers } from '../../datastores/handlers/index'
import { getLocalChannelArchive } from '../helpers/api/local'
import { createRediscover } from '../helpers/picks/rediscover'

/** @type {import('vue').ShallowRef<import('../helpers/picks/rediscover').OlderVideo[]>} */
const videos = shallowRef([])
/** @type {import('vue').Ref<'loading' | 'ready' | 'empty' | 'offline'>} */
const status = ref('loading')
let run = 0

const rediscover = createRediscover({
  storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
  fetchArchive: getLocalChannelArchive,
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: Date.now,
  random: Math.random
})

/** Shows today's videos, looking for more only when the day's number is not complete yet. */
async function load() {
  const thisRun = ++run
  const isCancelled = () => thisRun !== run
  status.value = 'loading'

  const result = await rediscover.loadDay({
    subscriptions: store.getters.getProfileList[0]?.subscriptions ?? [],
    excludedVideoIds: new Set(Object.keys(store.getters.getHistoryCacheById)),
    limit: store.getters.getRediscoverDailyLimit,
    onChange: (list) => { if (!isCancelled()) { videos.value = list } },
    isCancelled
  })
  if (!isCancelled()) { status.value = result }
}

/** Stops reading channels. What was found is saved, and the next visit carries on. */
function stop() {
  run++
}

export function useRediscover() {
  return { videos, status, load, stop }
}
