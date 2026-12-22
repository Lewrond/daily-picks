import { computed } from 'vue'

import store from '../store/index'

import { parseList } from '../helpers/picks/context'
import { getTopic } from '../helpers/picks/topics'

/** Reads and changes the daily picks settings, keeping interests and blocked topics from contradicting each other. */
export function usePicksSettings() {
  /** @type {import('vue').ComputedRef<{ topic: string, weight: number }[]>} */
  const interests = computed(() => parseList(store.getters.getPicksInterests).filter(({ topic }) => getTopic(topic)))

  /** @type {import('vue').ComputedRef<string[]>} */
  const blocked = computed(() => parseList(store.getters.getPicksBlockedTopics))

  /** @type {import('vue').ComputedRef<number>} 0 means unlimited */
  const limit = computed(() => store.getters.getPicksDailyLimit)

  /**
   * @param {string} topic
   * @param {0 | 1 | 2} weight
   */
  function setInterest(topic, weight) {
    const others = interests.value.filter(interest => interest.topic !== topic)
    store.dispatch('updatePicksInterests', JSON.stringify(weight === 0 ? others : [...others, { topic, weight }]))

    if (weight !== 0 && blocked.value.includes(topic)) { toggleBlocked(topic) }
  }

  /**
   * @param {string} topic
   */
  function toggleBlocked(topic) {
    const isBlocked = blocked.value.includes(topic)
    store.dispatch('updatePicksBlockedTopics', JSON.stringify(
      isBlocked ? blocked.value.filter(other => other !== topic) : [...blocked.value, topic]
    ))

    if (!isBlocked && interests.value.some(interest => interest.topic === topic)) { setInterest(topic, 0) }
  }

  /**
   * @param {number} value
   */
  function setLimit(value) {
    store.dispatch('updatePicksDailyLimit', value === 0 ? 0 : Math.min(20, Math.max(1, value)))
  }

  return { interests, blocked, limit, setInterest, toggleBlocked, setLimit }
}
