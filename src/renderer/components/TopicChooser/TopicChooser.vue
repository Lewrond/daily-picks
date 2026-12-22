<template>
  <div class="chooser">
    <section
      class="topics"
      :aria-label="t('Picks.Interests')"
    >
      <fieldset
        v-for="topic in shownTopics"
        :key="topic"
        class="topic"
      >
        <legend class="topicName">
          {{ topicName(topic) }}
        </legend>
        <div class="levels">
          <label
            v-for="level in levels"
            :key="level.weight"
            class="level"
            :class="{ chosen: weightOf(topic) === level.weight }"
          >
            <input
              type="radio"
              class="levelInput"
              :name="`${id}-${topic}`"
              :checked="weightOf(topic) === level.weight"
              @change="setInterest(topic, level.weight)"
            >
            {{ level.name }}
          </label>
        </div>
      </fieldset>
    </section>
    <button
      v-if="!showAll"
      type="button"
      class="textButton"
      @click="showAll = true"
    >
      {{ t('Picks.Show all topics', { count: TOPICS.length }) }}
    </button>

    <section class="group">
      <h2 class="heading">
        {{ t('Picks.Never show me') }}
      </h2>
      <p class="hint">
        {{ t('Picks.Never show me hint') }}
      </p>
      <div class="chips">
        <button
          v-for="topic in blockableTopics"
          :key="topic"
          type="button"
          class="chip"
          :class="{ chosen: blocked.includes(topic) }"
          :aria-pressed="blocked.includes(topic)"
          @click="toggleBlocked(topic)"
        >
          {{ topicName(topic) }}
        </button>
      </div>
    </section>

    <section class="group">
      <h2 class="heading">
        {{ t('Picks.Daily number') }}
      </h2>
      <div class="amount">
        <button
          type="button"
          class="step"
          :aria-label="t('Picks.Fewer')"
          :disabled="limit <= 1"
          @click="setLimit(limit - 1)"
        >
          {{ MINUS }}
        </button>
        <span
          class="number"
          role="status"
        >{{ limit === 0 ? INFINITY_SIGN : limit }}</span>
        <button
          type="button"
          class="step"
          :aria-label="t('Picks.More')"
          :disabled="limit === 0 || limit >= 20"
          @click="setLimit(limit + 1)"
        >
          {{ PLUS }}
        </button>
        <label class="unlimited">
          <input
            type="checkbox"
            :checked="limit === 0"
            @change="setLimit($event.target.checked ? 0 : 5)"
          >
          {{ t('Picks.Unlimited') }}
        </label>
      </div>
      <p class="hint">
        {{ t('Picks.Limit hint') }}
      </p>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePicksSettings } from '../../composables/picks-settings'
import { TOPICS } from '../../helpers/picks/topics'

const MINUS = '−'
const PLUS = '+'
const INFINITY_SIGN = '∞'

const STARTING_TOPICS = [
  'history', 'painting', 'physics', 'architecture', 'woodworking', 'astronomy', 'wildlife', 'classical-music',
  'philosophy', 'engineering', 'cooking', 'film'
]

/** These aren't in the trusted list, so there's nothing to choose from; they are remembered for search filters. */
const UNWANTED_TOPICS = ['gaming', 'reactions', 'drama', 'celebrities', 'unboxing', 'sport']

const { t, locale } = useI18n()
const id = useId()

const { interests, blocked, limit, setInterest, toggleBlocked, setLimit } = usePicksSettings()

const levels = computed(() => [
  { name: t('Picks.Off'), weight: 0 },
  { name: t('Picks.Some'), weight: 1 },
  { name: t('Picks.Lots'), weight: 2 }
])

const showAll = ref(false)

const allTopics = computed(() => {
  return TOPICS.map(topic => topic.id)
    .sort((a, b) => topicName(a).localeCompare(topicName(b), locale.value))
})

const shownTopics = computed(() => {
  if (showAll.value) { return allTopics.value }

  const others = interests.value.map(({ topic }) => topic).filter(topic => !STARTING_TOPICS.includes(topic))
  return [...STARTING_TOPICS, ...others]
})

const blockableTopics = computed(() => showAll.value ? [...UNWANTED_TOPICS, ...allTopics.value] : UNWANTED_TOPICS)

/**
 * @param {string} topic
 */
function topicName(topic) {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return t(`Picks.Topics.${topic}`)
}

/**
 * @param {string} topic
 */
function weightOf(topic) {
  return interests.value.find(interest => interest.topic === topic)?.weight ?? 0
}
</script>

<style scoped src="./TopicChooser.css" />
