<template>
  <section
    v-if="channels.length > 0"
    class="news"
    :aria-label="t('Picks.New channels.Title', { count: channels.length }, channels.length)"
  >
    <header class="top">
      <h2 class="heading">
        {{ t('Picks.New channels.Title', { count: channels.length }, channels.length) }}
      </h2>
      <button
        type="button"
        class="button"
        @click="store.dispatch('markNewChannelsRead')"
      >
        {{ t('Picks.New channels.Done') }}
      </button>
    </header>
    <p class="hint">
      {{ t('Picks.New channels.Explanation') }}
    </p>
    <ul class="list">
      <li
        v-for="channel in shown"
        :key="channel.id"
        class="channel"
      >
        <span class="about">
          <RouterLink
            class="name"
            :to="`/channel/${channel.id}`"
          >{{ channel.name }}</RouterLink>
          <span class="hint">
            {{ `${topicNames(channel)} ·` }}
            <FoundOn :source="channel.source" />
          </span>
        </span>
        <button
          type="button"
          class="button"
          :aria-label="`${isRemoved(channel) ? t('Picks.Put back') : t('Picks.Remove')}: ${channel.name}`"
          @click="toggle(channel)"
        >
          {{ isRemoved(channel) ? t('Picks.Put back') : t('Picks.Remove') }}
        </button>
      </li>
    </ul>
    <button
      v-if="shown.length < channels.length"
      type="button"
      class="button"
      @click="isOpen = true"
    >
      {{ t('Picks.New channels.Show all', { count: channels.length }) }}
    </button>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FoundOn from '../FoundOn/FoundOn.vue'

import store from '../../store/index'

import { parseList } from '../../helpers/picks/context'

const SHOWN_AT_FIRST = 5

const { t, locale } = useI18n()
const isOpen = ref(false)

/** @type {import('vue').ComputedRef<import('../../helpers/picks/finds').FoundChannel[]>} */
const channels = computed(() => store.getters.getNewChannels)
const shown = computed(() => isOpen.value ? channels.value : channels.value.slice(0, SHOWN_AT_FIRST))

/** @type {import('vue').ComputedRef<string[]>} */
const removed = computed(() => parseList(store.getters.getPicksRemovedChannels))

const isRemoved = ({ name }) => removed.value.includes(name)

function topicNames({ topics }) {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return new Intl.ListFormat(locale.value, { type: 'unit' }).format(topics.map(topic => t(`Picks.Topics.${topic}`)))
}

/**
 * @param {import('../../helpers/picks/finds').FoundChannel} channel
 */
function toggle(channel) {
  store.dispatch('updatePicksRemovedChannels', JSON.stringify(
    isRemoved(channel) ? removed.value.filter(name => name !== channel.name) : [...removed.value, channel.name]
  ))
}
</script>

<style scoped>
.news {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius);
  background-color: var(--picks-panel);
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  inline-size: 100%;
}

.heading {
  margin: 0;
  font-size: 21px;
}

.hint {
  margin: 0;
  color: var(--tertiary-text-color);
}

.list {
  inline-size: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.channel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-block: 8px;
  border-block-end: 1px solid var(--picks-line);
}

.about {
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

.name {
  color: inherit;
  font-weight: 700;
}

.button {
  flex: none;
  min-block-size: 44px;
  padding-inline: 14px;
  border: 1px solid var(--picks-line);
  border-radius: var(--radius);
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
</style>
