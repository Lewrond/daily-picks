<template>
  <section
    v-if="isShown"
    class="prompt"
    :aria-label="t('Picks.Worth your time')"
  >
    <strong class="question">{{ t('Picks.Worth your time') }}</strong>
    <span class="answers">
      <button
        type="button"
        class="answer"
        @click="answer('worth-it')"
      >
        {{ t('Yes') }}
      </button>
      <button
        type="button"
        class="answer"
        @click="answer('not-worth-it')"
      >
        {{ t('No') }}
      </button>
      <button
        type="button"
        class="answer"
        @click="isDismissed = true"
      >
        {{ t('Picks.Skip') }}
      </button>
    </span>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import store from '../../store/index'

const WATCHED_SHARE = 0.8

const props = defineProps({
  videoId: {
    type: String,
    required: true
  },
  /** from 0 to 1 */
  progress: {
    type: Number,
    required: true
  }
})

const { t } = useI18n()

const isDismissed = ref(false)
const hasWatched = ref(false)

watch(() => props.videoId, () => {
  isDismissed.value = false
  hasWatched.value = false
})

// Stays up when someone jumps back to an earlier part
watch(() => props.progress, (progress) => {
  if (progress >= WATCHED_SHARE) { hasWatched.value = true }
})

const pick = computed(() => store.getters.getTodaysPicks.find(({ video }) => video.videoId === props.videoId))
const isShown = computed(() => hasWatched.value && !isDismissed.value && pick.value != null && pick.value.worth == null)

/**
 * @param {'worth-it' | 'not-worth-it'} kind
 */
function answer(kind) {
  store.dispatch('sendPickFeedback', { videoId: props.videoId, kind })
}
</script>

<style scoped>
.prompt {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  margin-block: 0 16px;
  padding: 16px 20px;
  border-radius: var(--radius-large);
  background-color: var(--picks-panel);
  color: var(--primary-text-color);
}

.question {
  font-size: 21px;
}

.answers {
  display: flex;
  gap: 10px;
}

.answer {
  min-block-size: 44px;
  padding-inline: 20px;
  border: 1px solid var(--picks-line);
  border-radius: var(--radius);
  background: none;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}
</style>
