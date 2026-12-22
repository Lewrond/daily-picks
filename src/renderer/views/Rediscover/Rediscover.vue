<template>
  <main class="page">
    <header class="top">
      <div>
        <h1 class="title">
          {{ t('Picks.Rediscover') }}
        </h1>
        <p class="intro">
          {{ t('Picks.Older.Intro') }}
        </p>
      </div>
      <button
        v-if="hasSubscriptions"
        type="button"
        class="mainButton"
        :disabled="status === 'loading'"
        @click="shuffle"
      >
        {{ t('Picks.Older.Shuffle') }}
      </button>
    </header>

    <div
      v-if="!hasSubscriptions"
      class="message"
    >
      <h2>{{ t('Picks.Older.No subscriptions') }}</h2>
      <p>
        <RouterLink
          class="textButton"
          to="/settings"
        >
          {{ t('Picks.Older.Import in settings') }}
        </RouterLink>
      </p>
    </div>
    <div
      v-else-if="status === 'offline'"
      class="message"
      role="alert"
    >
      <h2>{{ t('Picks.YouTube unreachable') }}</h2>
      <p>{{ t('Picks.Check your connection') }}</p>
    </div>
    <p
      v-else-if="status === 'empty'"
      class="message"
    >
      {{ t('Picks.Older.None left') }}
    </p>

    <ul
      v-if="videos.length > 0"
      class="videos"
    >
      <li
        v-for="video in videos"
        :key="video.videoId"
      >
        <RouterLink
          class="card"
          :to="`/watch/${video.videoId}`"
        >
          <img
            class="image"
            :src="`https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`"
            alt=""
          >
          <span class="name">{{ video.title }}</span>
        </RouterLink>
        <p class="details">
          <I18nT
            keypath="Picks.Details"
            scope="global"
          >
            <template #channel>
              <RouterLink
                class="channel"
                :to="`/channel/${video.authorId}`"
              >
                {{ video.author }}
              </RouterLink>
            </template>
            <template #minutes>
              {{ Math.max(1, Math.round(video.lengthSeconds / 60)) }}
            </template>
            <template #topic>
              {{ yearFormat.format(video.published) }}
            </template>
          </I18nT>
        </p>
      </li>
    </ul>

    <p
      v-if="status === 'loading'"
      class="hint"
      role="status"
    >
      {{ t('Picks.Older.Looking') }}
    </p>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, watch } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'

import store from '../../store/index'

import { useRediscover } from '../../composables/rediscover'

const { t, locale } = useI18n()
const { videos, status, shuffle, stop } = useRediscover()

const yearFormat = computed(() => new Intl.DateTimeFormat(locale.value, { year: 'numeric' }))

/** @type {import('vue').ComputedRef<boolean>} */
const hasSubscriptions = computed(() => store.getters.getProfileList[0]?.subscriptions.length > 0)

watch(hasSubscriptions, (value) => {
  if (value && status.value === 'new') { shuffle() }
}, { immediate: true })

onBeforeUnmount(stop)
</script>

<style scoped src="../Picks/Picks.css" />
<style scoped>
.top {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: var(--space-3);
}

.videos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
  gap: 32px 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: inherit;
  text-decoration: none;
}

.image {
  inline-size: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius);
  background-color: var(--picks-panel);
  object-fit: cover;
}

.name {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.card:hover .name,
.channel:hover {
  text-decoration: underline;
}

.details {
  margin-block: 4px 0;
  color: var(--tertiary-text-color);
  font-size: 16px;
  overflow-wrap: anywhere;
}

.channel {
  color: inherit;
  text-decoration: none;
}
</style>
