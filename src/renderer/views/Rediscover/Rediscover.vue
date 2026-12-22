<template>
  <main class="page">
    <header>
      <h1 class="title">
        {{ t('Picks.Rediscover') }}
      </h1>
      <p class="intro">
        {{ t('Picks.Older.Intro') }}
      </p>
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
      v-else-if="status === 'offline' && videos.length === 0"
      class="message"
      role="alert"
    >
      <h2>{{ t('Picks.YouTube unreachable') }}</h2>
      <p>{{ t('Picks.Check your connection') }}</p>
      <button
        type="button"
        class="mainButton"
        @click="load"
      >
        {{ t('Picks.Retry') }}
      </button>
    </div>
    <p
      v-else-if="status === 'empty'"
      class="message"
    >
      {{ t('Picks.Older.None left') }}
    </p>

    <p
      v-if="dismissed"
      class="notice"
      role="status"
    >
      {{ t('Picks.Older.Wont suggest', { title: dismissed.title }) }}
      <button
        type="button"
        class="textButton"
        @click="leaveOutChannel"
      >
        {{ t('Picks.Older.Leave out channel', { channel: dismissed.author }) }}
      </button>
    </p>

    <ul
      v-if="videos.length > 0"
      class="videos"
    >
      <li
        v-for="video in videos"
        :key="video.videoId"
      >
        <VideoTile :video="video">
          <button
            type="button"
            @click="alreadyWatched(video)"
          >
            {{ t('Picks.Older.Already watched') }}
          </button>
          <button
            type="button"
            @click="dontSuggest(video)"
          >
            {{ t('Picks.Older.Dont suggest') }}
          </button>
        </VideoTile>
      </li>
    </ul>

    <p
      v-if="status === 'loading'"
      class="hint"
      role="status"
    >
      {{ t('Picks.Older.Looking') }}
    </p>
    <p
      v-else-if="videos.length > 0"
      class="hint"
    >
      {{ t('Picks.More at 4 am') }}
    </p>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import VideoTile from '../../components/VideoTile/VideoTile.vue'

import store from '../../store/index'

import { useRediscover } from '../../composables/rediscover'
import { showToast } from '../../helpers/utils'

const { t } = useI18n()
const { videos, status, load, stop, dismiss, removeChannel } = useRediscover()

/** @type {import('vue').Ref<import('../../helpers/picks/rediscover').OlderVideo | null>} the last one that was not wanted */
const dismissed = ref(null)

/** @type {import('vue').ComputedRef<boolean>} */
const hasSubscriptions = computed(() => store.getters.getProfileList[0]?.subscriptions.length > 0)

watch(hasSubscriptions, (value) => {
  if (value) { load() }
}, { immediate: true })

/**
 * @param {import('../../helpers/picks/rediscover').OlderVideo} video
 */
async function alreadyWatched(video) {
  dismissed.value = null
  const { videoId, title, author, authorId, published, viewCount, lengthSeconds } = video
  await store.dispatch('updateHistory', {
    videoId,
    title,
    author,
    authorId,
    published,
    description: '',
    viewCount,
    lengthSeconds,
    watchProgress: 0,
    timeWatched: Date.now(),
    isLive: false,
    isStation: false,
    isPremiere: false,
    type: 'video'
  })
  showToast(t('Picks.Older.Added to history'))
  await dismiss(videoId)
}

/**
 * @param {import('../../helpers/picks/rediscover').OlderVideo} video
 */
async function dontSuggest(video) {
  dismissed.value = video
  await dismiss(video.videoId)
}

async function leaveOutChannel() {
  const { author, authorId } = dismissed.value
  dismissed.value = null
  await removeChannel(authorId)
  showToast(t('Picks.Older.Channel left out', { channel: author }))

  for (const { videoId } of videos.value.filter(video => video.authorId === authorId)) { await dismiss(videoId) }
}

onBeforeUnmount(stop)
</script>

<style scoped src="../Picks/Picks.css" />
<style scoped>
.videos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
  gap: 32px 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
