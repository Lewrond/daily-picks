<template>
  <main class="page">
    <header>
      <h1 class="title">
        {{ t('Picks.Music.Title') }}
      </h1>
      <p class="intro">
        {{ isChoosing ? t('Picks.Music.Setup intro') : t('Picks.Music.Intro') }}
      </p>
      <button
        v-if="!isChoosing"
        type="button"
        class="textButton"
        @click="change"
      >
        {{ t('Picks.Music.Change genres') }}
      </button>
    </header>

    <template v-if="isChoosing">
      <MusicChooser />
      <div class="finish">
        <button
          type="button"
          class="mainButton"
          :disabled="interests.length === 0"
          @click="finish"
        >
          {{ t('Picks.Music.Find music') }}
        </button>
        <span
          v-if="interests.length === 0"
          class="hint"
        >
          {{ t('Picks.Music.Choose at least one') }}
        </span>
      </div>
    </template>

    <template v-else>
      <ul
        v-if="tracks.length > 0"
        class="tracks"
      >
        <li
          v-for="track in tracks"
          :key="track.video.videoId"
        >
          <VideoTile :video="track.video">
            <template #about>
              <p class="about">
                {{ genreName(track.genre) }}{{ track.isSurprise ? ` · ${t('Picks.Music.Surprise')}` : '' }}
              </p>
              <p class="about">
                <a
                  v-if="track.source.url"
                  :href="track.source.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >{{ sourceText(track.source) }}</a>
              </p>
            </template>
            <button
              type="button"
              :aria-pressed="track.liked === true"
              @click="like(track.video.videoId)"
            >
              {{ track.liked ? t('Picks.Music.More confirmed') : t('Picks.More like this') }}
            </button>
            <button
              type="button"
              @click="dismiss(track.video.videoId, true)"
            >
              {{ t('Picks.Not for me') }}
            </button>
            <button
              type="button"
              @click="dismiss(track.video.videoId, false)"
            >
              {{ t('Picks.Music.Know them') }}
            </button>
          </VideoTile>
        </li>
      </ul>

      <p
        v-if="status === 'loading'"
        class="hint"
        role="status"
      >
        {{ t('Picks.Music.Looking') }}
      </p>
      <div
        v-else-if="status === 'offline'"
        class="message"
        role="alert"
      >
        <p>{{ t('Picks.Music.Offline') }}</p>
        <button
          type="button"
          class="mainButton"
          @click="load"
        >
          {{ t('Picks.Retry') }}
        </button>
      </div>
      <p
        v-else
        class="hint"
      >
        {{ status === 'short' ? t('Picks.Music.Short') : t('Picks.More at 4 am') }}
      </p>
    </template>
  </main>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import MusicChooser from '../../components/MusicChooser/MusicChooser.vue'
import VideoTile from '../../components/VideoTile/VideoTile.vue'

import store from '../../store/index'

import { useMusic, useMusicSettings } from '../../composables/music'

const { t } = useI18n()
const { tracks, status, load, stop, dismiss, like } = useMusic()
const { interests } = useMusicSettings()

const isChoosing = ref(!store.getters.getMusicSetupDone)

/**
 * @param {string} genre
 */
function genreName(genre) {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return t(`Picks.Music.Names.${genre}`)
}

/**
 * @param {import('../../helpers/music/music').Source} source
 */
function sourceText({ name, writer }) {
  return writer ? t('Picks.Music.Recommended by writer', { writer, name }) : t('Picks.Music.Recommended by', { name })
}

function change() {
  stop()
  isChoosing.value = true
}

async function finish() {
  await store.dispatch('updateMusicSetupDone', true)
  isChoosing.value = false
  load()
}

onMounted(() => { if (!isChoosing.value) { load() } })
onBeforeUnmount(stop)
</script>

<style scoped src="../Picks/Picks.css" />
<style scoped>
.tracks {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
  gap: 32px 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.about {
  margin: 0;
  color: var(--tertiary-text-color);
  font-size: 16px;
}

.about a {
  color: inherit;
}
</style>
