<template>
  <div class="chooser">
    <section
      class="genres"
      :aria-label="t('Picks.Music.Genres')"
    >
      <fieldset
        v-for="genre in genres"
        :key="genre"
        class="genre"
      >
        <legend class="genreName">
          {{ genreName(genre) }}
        </legend>
        <div class="levels">
          <label
            v-for="level in levels"
            :key="level.weight"
            class="level"
            :class="{ chosen: weightOf(genre) === level.weight }"
          >
            <input
              type="radio"
              class="levelInput"
              :name="`${id}-${genre}`"
              :checked="weightOf(genre) === level.weight"
              @change="setGenre(genre, level.weight)"
            >
            {{ level.name }}
          </label>
        </div>
      </fieldset>
    </section>
    <p class="hint">
      {{ t('Picks.Music.Never hint') }}
    </p>
    <div class="options">
      <label class="option">
        <input
          type="checkbox"
          :checked="store.getters.getMusicWithoutAlbums"
          @change="store.dispatch('updateMusicWithoutAlbums', $event.target.checked)"
        >
        {{ t('Picks.Music.Leave out albums') }}
      </label>
      <label class="option">
        <input
          type="checkbox"
          :checked="store.getters.getMusicWithoutLive"
          @change="store.dispatch('updateMusicWithoutLive', $event.target.checked)"
        >
        {{ t('Picks.Music.Leave out live') }}
      </label>
    </div>
    <FtSlider
      :label="t('Picks.Music.Daily number')"
      :default-value="store.getters.getMusicDailyLimit"
      :min-value="1"
      :max-value="20"
      :step="1"
      @change="store.dispatch('updateMusicDailyLimit', $event)"
    />
  </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import FtSlider from '../FtSlider/FtSlider.vue'

import store from '../../store/index'

import { useMusicSettings } from '../../composables/music'
import { GENRES } from '../../helpers/music/genres'

const { t, locale } = useI18n()
const id = useId()
const { setGenre, weightOf } = useMusicSettings()

const levels = computed(() => [
  { name: t('Picks.Music.Never'), weight: -1 },
  { name: t('Picks.Off'), weight: 0 },
  { name: t('Picks.Some'), weight: 1 },
  { name: t('Picks.Lots'), weight: 2 }
])

const genres = computed(() => {
  return GENRES.map(genre => genre.id).toSorted((a, b) => genreName(a).localeCompare(genreName(b), locale.value))
})

/**
 * @param {string} genre
 */
function genreName(genre) {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return t(`Picks.Music.Names.${genre}`)
}
</script>

<style scoped>
.chooser {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.genres {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
  column-gap: 56px;
}

.genre {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px 16px;
  min-inline-size: 0;
  margin: 0;
  padding: 6px 0;
  border: 0;
  border-block-end: 1px solid var(--picks-line);
}

.genreName {
  float: inline-start;
  flex: 1;
  padding: 0;
  font-size: 18px;
}

.levels {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 2px;
  border-radius: var(--radius);
  background-color: var(--picks-panel);
}

.level {
  position: relative;
  display: flex;
  align-items: center;
  min-block-size: 44px;
  padding-inline: 12px;
  border-radius: var(--radius);
  color: var(--tertiary-text-color);
  cursor: pointer;
}

.level:focus-within {
  outline: 2px solid var(--picks-accent);
}

.chosen {
  background-color: var(--picks-accent);
  color: var(--picks-on-accent);
  font-weight: 700;
}

.levelInput {
  position: absolute;
  opacity: 0;
}

@media only screen and (width <= 480px) {
  .genre {
    flex-wrap: wrap;
  }
}

.hint {
  margin: 0;
  color: var(--tertiary-text-color);
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: 0 32px;
}

.option {
  display: flex;
  align-items: center;
  gap: 10px;
  min-block-size: 44px;
  cursor: pointer;
}

.option input {
  inline-size: 20px;
  block-size: 20px;
  accent-color: var(--picks-accent);
}
</style>
