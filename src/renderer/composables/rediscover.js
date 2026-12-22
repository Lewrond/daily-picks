import { ref, shallowRef } from 'vue'

import store from '../store/index'

import { DBPicksHandlers } from '../../datastores/handlers/index'
import { getLocalChannelArchive } from '../helpers/api/local'
import { createRediscover } from '../helpers/picks/rediscover'

const BATCH = 12

// Kept outside the page, so that going back from a video shows the same ones
/** @type {import('vue').ShallowRef<import('../helpers/picks/rediscover').OlderVideo[]>} */
const videos = shallowRef([])
/** @type {import('vue').Ref<'new' | 'loading' | 'ready' | 'empty' | 'offline'>} */
const status = ref('new')
const shown = new Set()
let run = 0

const rediscover = createRediscover({
  storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
  fetchArchive: getLocalChannelArchive,
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: Date.now,
  random: Math.random
})

/** Replaces what is on the page with another random set. */
async function shuffle() {
  const thisRun = ++run
  videos.value = []
  status.value = 'loading'

  const result = await rediscover.find({
    subscriptions: store.getters.getProfileList[0]?.subscriptions ?? [],
    excludedVideoIds: new Set([...Object.keys(store.getters.getHistoryCacheById), ...shown]),
    count: BATCH,
    onFound: (video) => {
      shown.add(video.videoId)
      videos.value = [...videos.value, video]
    },
    isCancelled: () => thisRun !== run
  })
  if (thisRun === run) { status.value = result }
}

/** Stops reading channels, keeping what was found so far. */
function stop() {
  if (status.value !== 'loading') { return }

  run++
  status.value = videos.value.length > 0 ? 'ready' : 'new'
}

export function useRediscover() {
  return { videos, status, shuffle, stop }
}
