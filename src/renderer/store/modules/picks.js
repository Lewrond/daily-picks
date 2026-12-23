import trustedChannels from '../../../../static/trusted-channels.json'
import { DBPicksHandlers } from '../../../datastores/handlers/index'
import { findLocalChannelId, getLocalChannelId, getLocalChannelVideos, getLocalVideoDetails, getLocalVideoOrigin } from '../../helpers/api/local'
import { buildContext } from '../../helpers/picks/context'
import { createFinds } from '../../helpers/picks/finds'
import { togglePinned } from '../../helpers/picks/pins'
import { createPicksEngine } from '../../helpers/picks/engine'
import { SOURCES } from '../../helpers/picks/sources'
import { fetchPage } from '../../helpers/fetch-page'
import { withTimeLimit } from '../../helpers/time-limit'

/** @type {ReturnType<typeof createPicksEngine> | null} */
let engine = null
let isChecking = false

const finds = createFinds({
  storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
  sources: SOURCES,
  fetchPage,
  fetchOrigin: withTimeLimit(getLocalVideoOrigin),
  findChannel: withTimeLimit(getLocalChannelId),
  fetchChannel: withTimeLimit(getLocalChannelVideos),
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  now: Date.now
})

const state = {
  /** @type {import('../../helpers/picks/pins').PinnedVideo[]} */
  pinnedVideos: [],
  /** @type {import('../../helpers/picks/finds').FoundChannel[]} */
  foundChannels: [],
  /** @type {import('../../helpers/picks/finds').FoundChannel[]} */
  newChannels: [],
  status: 'loading',
  /** @type {{ step: 'channels' | 'videos', count: number } | null} */
  progress: null,
  day: null,
  picks: []
}

const getters = {
  getPinnedVideos: (state) => state.pinnedVideos,

  /** How far choosing today's picks is. */
  getPicksProgress: (state) => state.progress,

  /** Channels that were added from recommendations on other sites. */
  getFoundChannels: (state) => state.foundChannels,

  /** Those the person has not been told about yet. */
  getNewChannels: (state) => state.newChannels,

  /** @returns {import('../../helpers/picks/engine').Pick[]} */
  getTodaysPicks: (state) => state.picks,

  /** @returns {'setup' | 'loading' | 'ready' | 'short' | 'stale' | 'past' | 'error'} */
  getPicksStatus: (state) => state.status,

  /** @returns {string | null} */
  getPicksDay: (state) => state.day
}

/**
 * @param {any} rootState
 * @param {any} rootGetters
 */
function getEngine(rootState, rootGetters, commit) {
  engine ??= createPicksEngine({
    storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
    fetchChannel: withTimeLimit(getLocalChannelVideos),
    findChannelId: withTimeLimit(findLocalChannelId),
    fetchDetails: withTimeLimit(getLocalVideoDetails),
    wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
    now: Date.now,
    onProgress: progress => commit('setPicksProgress', progress),
    getContext: () => buildContext({
      now: Date.now(),
      // The first ones are read first when there is time
      channels: [...rootState.picks.foundChannels, ...trustedChannels],
      pinnedIds: new Set(rootState.picks.pinnedVideos.map(({ videoId }) => videoId)),
      subscribedIds: rootGetters.getSubscribedChannelIdSet,
      history: Object.values(rootState.history.historyCacheById),
      settings: rootState.settings
    })
  })
  return engine
}

const actions = {
  async loadPinnedVideos({ commit }) {
    commit('setPinnedVideos', (await DBPicksHandlers.find('pins'))?.videos ?? [])
  },

  /**
   * @param {any} context
   * @param {import('../../helpers/picks/pins').PinnedVideo} video
   */
  async togglePinnedVideo({ commit, state }, video) {
    const videos = togglePinned(state.pinnedVideos, video)
    commit('setPinnedVideos', videos)
    await DBPicksHandlers.upsert({ _id: 'pins', videos: videos.map(pin => ({ ...pin })) })
  },

  async loadFoundChannels({ commit }) {
    commit('setFoundChannels', { channels: await finds.list(), news: await finds.listNew() })
  },

  /** Once a week, adds channels that people recommend on other sites. */
  async checkForNewChannels({ dispatch }) {
    if (isChecking) { return }

    isChecking = true
    try {
      await finds.check(trustedChannels)
      await dispatch('loadFoundChannels')
    } finally {
      isChecking = false
    }
  },

  async markNewChannelsRead({ commit, state }) {
    const ids = state.newChannels.map(({ id }) => id)
    commit('setFoundChannels', { channels: state.foundChannels, news: [] })
    await finds.markRead(ids)
  },

  /** Shows today's picks. Called when the page is opened, so picks never change under the reader. */
  async loadTodaysPicks({ commit, dispatch, rootState, rootGetters }) {
    const picks = getEngine(rootState, rootGetters, commit)
    commit('setPicksProgress', null)
    commit('setPicksStatus', 'loading')

    try {
      await dispatch('loadFoundChannels')
      const result = await picks.loadToday()
      commit('setPicks', result)

      if (result.status === 'ready' || result.status === 'short') {
        dispatch('checkForNewChannels').catch(console.error).then(() => picks.refreshInBackground()).catch(console.error)
      }
    } catch (error) {
      console.error(error)
      commit('setPicksStatus', 'error')
    }
  },

  /** Lets the watch page know today's picks when it is opened first, for example after a reload. */
  async showSavedPicks({ commit, state, rootState, rootGetters }) {
    if (state.day !== null) { return }

    const saved = await getEngine(rootState, rootGetters, commit).loadSaved()
    if (saved && state.day === null) { commit('setPicks', saved) }
  },

  /**
   * @param {any} context
   * @param {string} day
   * @returns {Promise<boolean>} false when nothing was chosen that day
   */
  async loadPicksOfDay({ commit, rootState, rootGetters }, day) {
    const result = await getEngine(rootState, rootGetters, commit).loadDay(day)
    if (result) { commit('setPicks', result) }
    return result !== null
  },

  /**
   * @param {any} context
   * @param {string[]} days
   */
  countPicksOfDays({ commit, rootState, rootGetters }, days) {
    return getEngine(rootState, rootGetters, commit).countPicks(days)
  },

  async loadMorePicks({ commit, rootState, rootGetters }) {
    commit('setPicks', await getEngine(rootState, rootGetters, commit).loadMore())
  },

  /**
   * @param {any} context
   * @param {{ videoId: string, kind: import('../../helpers/picks/engine').FeedbackKind }} feedback
   */
  async sendPickFeedback({ commit, state, rootState, rootGetters }, { videoId, kind }) {
    const { status, day } = state
    const result = await getEngine(rootState, rootGetters, commit).sendFeedback({ day, videoId, kind })
    commit('setPicks', status === 'stale' || status === 'past' ? { ...result, status } : result)
  },

  /**
   * @param {any} context
   * @param {string} videoId
   */
  async replaceUnavailablePick({ commit, state, rootState, rootGetters }, videoId) {
    // Earlier days are a record, so nothing is swapped in
    if (state.status === 'past' || !state.picks.some(({ video }) => video.videoId === videoId)) { return }

    commit('setPicks', await getEngine(rootState, rootGetters, commit).reportUnavailable({ day: state.day, videoId }))
  },

  async forgetPicks({ commit }) {
    await DBPicksHandlers.deleteAll()
    engine = null
    commit('setFoundChannels', { channels: [], news: [] })
    commit('setPicks', { status: 'loading', day: null, picks: [] })
  }
}

const mutations = {
  setPinnedVideos(state, videos) {
    state.pinnedVideos = videos
  },

  setFoundChannels(state, { channels, news }) {
    state.foundChannels = channels
    state.newChannels = news
  },

  setPicksProgress(state, progress) {
    state.progress = progress
  },

  setPicksStatus(state, status) {
    state.status = status
  },

  setPicks(state, { status, day, picks }) {
    state.status = status
    state.day = day
    state.picks = picks
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
