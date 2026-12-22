import trustedChannels from '../../../../static/trusted-channels.json'
import { DBPicksHandlers } from '../../../datastores/handlers/index'
import { findLocalChannelId, getLocalChannelArchive, getLocalChannelVideos, getLocalVideoInfo } from '../../helpers/api/local'
import { buildContext } from '../../helpers/picks/context'
import { extractDetails } from '../../helpers/picks/details'
import { createPicksEngine } from '../../helpers/picks/engine'

/** @type {ReturnType<typeof createPicksEngine> | null} */
let engine = null

const state = {
  status: 'loading',
  day: null,
  picks: []
}

const getters = {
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
function getEngine(rootState, rootGetters) {
  engine ??= createPicksEngine({
    storage: { get: id => DBPicksHandlers.find(id), set: doc => DBPicksHandlers.upsert(doc) },
    fetchChannel: getLocalChannelVideos,
    fetchArchive: getLocalChannelArchive,
    findChannelId: findLocalChannelId,
    fetchDetails: async (id) => extractDetails((await getLocalVideoInfo(id)).info),
    wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
    now: Date.now,
    getContext: () => buildContext({
      now: Date.now(),
      channels: trustedChannels,
      subscribedIds: rootGetters.getSubscribedChannelIdSet,
      subscriptions: rootGetters.getProfileList[0]?.subscriptions ?? [],
      history: Object.values(rootState.history.historyCacheById),
      settings: rootState.settings
    })
  })
  return engine
}

const actions = {
  /** Shows today's picks. Called when the page is opened, so picks never change under the reader. */
  async loadTodaysPicks({ commit, rootState, rootGetters }) {
    const picks = getEngine(rootState, rootGetters)
    commit('setPicksStatus', 'loading')

    try {
      const result = await picks.loadToday()
      commit('setPicks', result)

      if (result.status === 'ready' || result.status === 'short') {
        picks.refreshInBackground().catch(console.error)
      }
    } catch (error) {
      console.error(error)
      commit('setPicksStatus', 'error')
    }
  },

  /** Lets the watch page know today's picks when it is opened first, for example after a reload. */
  async showSavedPicks({ commit, state, rootState, rootGetters }) {
    if (state.day !== null) { return }

    const saved = await getEngine(rootState, rootGetters).loadSaved()
    if (saved && state.day === null) { commit('setPicks', saved) }
  },

  /**
   * @param {any} context
   * @param {string} day
   * @returns {Promise<boolean>} false when nothing was chosen that day
   */
  async loadPicksOfDay({ commit, rootState, rootGetters }, day) {
    const result = await getEngine(rootState, rootGetters).loadDay(day)
    if (result) { commit('setPicks', result) }
    return result !== null
  },

  /**
   * @param {any} context
   * @param {string[]} days
   */
  countPicksOfDays({ rootState, rootGetters }, days) {
    return getEngine(rootState, rootGetters).countPicks(days)
  },

  async loadMorePicks({ commit, rootState, rootGetters }) {
    commit('setPicks', await getEngine(rootState, rootGetters).loadMore())
  },

  /**
   * @param {any} context
   * @param {{ videoId: string, kind: import('../../helpers/picks/engine').FeedbackKind }} feedback
   */
  async sendPickFeedback({ commit, state, rootState, rootGetters }, { videoId, kind }) {
    const { status, day } = state
    const result = await getEngine(rootState, rootGetters).sendFeedback({ day, videoId, kind })
    commit('setPicks', status === 'stale' || status === 'past' ? { ...result, status } : result)
  },

  /**
   * @param {any} context
   * @param {string} videoId
   */
  async replaceUnavailablePick({ commit, state, rootState, rootGetters }, videoId) {
    // Earlier days are a record, so nothing is swapped in
    if (state.status === 'past' || !state.picks.some(({ video }) => video.videoId === videoId)) { return }

    commit('setPicks', await getEngine(rootState, rootGetters).reportUnavailable({ day: state.day, videoId }))
  },

  async forgetPicks({ commit }) {
    await DBPicksHandlers.deleteAll()
    engine = null
    commit('setPicks', { status: 'loading', day: null, picks: [] })
  }
}

const mutations = {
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
