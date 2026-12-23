<template>
  <FtSettingsSection
    :title="t('Picks.Daily picks')"
  >
    <TopicChooser />
    <div class="sliders">
      <FtSlider
        :label="t('Picks.Popularity slider')"
        :default-value="Math.round(popularityWeight * 100)"
        :min-value="0"
        :max-value="40"
        :step="5"
        value-extension="%"
        @change="updatePopularityWeight"
      />
      <FtSlider
        :label="t('Picks.Wildcard slider')"
        :default-value="Math.round(wildcardShare * 100)"
        :min-value="0"
        :max-value="50"
        :step="10"
        value-extension="%"
        @change="updateWildcardShare"
      />
      <FtSlider
        :label="t('Picks.Older.Daily number')"
        :default-value="rediscoverDailyLimit"
        :min-value="1"
        :max-value="20"
        :step="1"
        @change="updateRediscoverDailyLimit"
      />
    </div>
    <p
      v-if="leftOut.length > 0"
      class="hint"
    >
      {{ t('Picks.Older.Left out', { count: leftOut.length }, leftOut.length) }}
      <button
        type="button"
        class="toggle"
        @click="store.dispatch('updateRediscoverRemovedChannels', '[]')"
      >
        {{ t('Picks.Put back') }}
      </button>
    </p>
    <p class="hint">
      {{ t('Picks.Changes tomorrow') }}
    </p>
    <details>
      <summary class="summary">
        {{ t('Picks.Channels we choose from', { count: channels.length - removed.length }) }}
      </summary>
      <ul class="channels">
        <li
          v-for="channel in channels"
          :key="channel.name"
          class="channel"
        >
          <span class="about">
            <RouterLink
              v-if="channel.id"
              :to="`/channel/${channel.id}`"
            >{{ channel.name }}</RouterLink>
            <span v-else>{{ channel.name }}</span>
            <span class="hint">
              {{ channel.reason }}
              <FoundOn
                v-if="channel.source"
                :source="channel.source"
              />
            </span>
          </span>
          <button
            type="button"
            class="toggle"
            @click="toggleChannel(channel.name)"
          >
            {{ removed.includes(channel.name) ? t('Picks.Put back') : t('Picks.Remove') }}
          </button>
        </li>
      </ul>
    </details>
  </FtSettingsSection>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import FoundOn from '../FoundOn/FoundOn.vue'
import FtSettingsSection from '../FtSettingsSection/FtSettingsSection.vue'
import FtSlider from '../FtSlider/FtSlider.vue'
import TopicChooser from '../TopicChooser/TopicChooser.vue'

import store from '../../store/index'

import trustedChannels from '../../../../static/trusted-channels.json'
import { parseList } from '../../helpers/picks/context'

const { t, locale } = useI18n()

const channels = computed(() => {
  return [...store.getters.getFoundChannels, ...trustedChannels].sort((a, b) => a.name.localeCompare(b.name, locale.value))
})

onMounted(() => store.dispatch('loadFoundChannels'))

/** @type {import('vue').ComputedRef<number>} */
const popularityWeight = computed(() => store.getters.getPicksPopularityWeight)

/** @type {import('vue').ComputedRef<number>} */
const wildcardShare = computed(() => store.getters.getPicksWildcardShare)

/** @type {import('vue').ComputedRef<number>} */
const rediscoverDailyLimit = computed(() => store.getters.getRediscoverDailyLimit)

/** @type {import('vue').ComputedRef<string[]>} channels left out of the rediscover page */
const leftOut = computed(() => parseList(store.getters.getRediscoverRemovedChannels))

/** @type {import('vue').ComputedRef<string[]>} */
const removed = computed(() => parseList(store.getters.getPicksRemovedChannels))

/**
 * @param {number} percent
 */
function updatePopularityWeight(percent) {
  store.dispatch('updatePicksPopularityWeight', percent / 100)
}

/**
 * @param {number} percent
 */
function updateWildcardShare(percent) {
  store.dispatch('updatePicksWildcardShare', percent / 100)
}

/**
 * @param {number} count
 */
function updateRediscoverDailyLimit(count) {
  store.dispatch('updateRediscoverDailyLimit', count)
}

/**
 * @param {string} name
 */
function toggleChannel(name) {
  store.dispatch('updatePicksRemovedChannels', JSON.stringify(
    removed.value.includes(name) ? removed.value.filter(other => other !== name) : [...removed.value, name]
  ))
}
</script>

<style scoped>
.sliders {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-block: 32px 8px;
}

.hint {
  color: var(--tertiary-text-color);
}

.summary {
  padding-block: 12px;
  font-weight: 700;
  cursor: pointer;
}

.channels {
  max-block-size: 420px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.channel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-block: 6px;
  border-block-end: 1px solid var(--picks-line);
}

.about {
  display: flex;
  flex-direction: column;
}

.toggle {
  flex: none;
  min-block-size: 44px;
  padding-inline: 14px;
  border: 1px solid var(--picks-line);
  border-radius: var(--radius);
  background: none;
  color: inherit;
  cursor: pointer;
}
</style>
