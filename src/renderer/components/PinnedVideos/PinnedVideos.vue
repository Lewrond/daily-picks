<template>
  <section
    v-if="pins.length > 0"
    :aria-label="t('Picks.Pins.Title')"
  >
    <h2 class="heading">
      {{ t('Picks.Pins.Title') }}
    </h2>
    <ul class="videos">
      <li
        v-for="pin in pins"
        :key="pin.videoId"
      >
        <VideoTile
          :video="pin"
          :progress="watchedShare(pin, store.getters.getHistoryCacheById[pin.videoId])"
        >
          <button
            type="button"
            @click="store.dispatch('togglePinnedVideo', pin)"
          >
            {{ t('Picks.Pins.Unpin') }}
          </button>
        </VideoTile>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import VideoTile from '../VideoTile/VideoTile.vue'

import store from '../../store/index'

import { watchedShare } from '../../helpers/picks/pins'

const { t } = useI18n()

/** @type {import('vue').ComputedRef<import('../../helpers/picks/pins').PinnedVideo[]>} */
const pins = computed(() => store.getters.getPinnedVideos)
</script>

<style scoped>
.heading {
  margin-block: 0 var(--space-3);
  font-size: 25px;
}

.videos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
