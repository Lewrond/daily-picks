<template>
  <article class="tile">
    <RouterLink
      class="card"
      :to="`/watch/${video.videoId}`"
    >
      <span class="picture">
        <img
          class="image"
          :src="`https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`"
          alt=""
        >
        <span
          v-if="progress > 0"
          class="progress"
          :style="{ inlineSize: `${progress * 100}%` }"
        />
      </span>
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
          {{ year }}
        </template>
      </I18nT>
    </p>
    <slot name="about" />
    <div class="actions">
      <slot />
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'

const props = defineProps({
  /** @type {import('vue').PropType<import('../../helpers/picks/pins').PinnedVideo>} */
  video: {
    type: Object,
    required: true
  },
  /** how much has been watched, from 0 to 1 */
  progress: {
    type: Number,
    default: 0
  }
})

const { locale } = useI18n()

const year = computed(() => {
  const { published } = props.video
  return published ? new Intl.DateTimeFormat(locale.value, { year: 'numeric' }).format(published) : ''
})
</script>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: inherit;
  text-decoration: none;
}

.picture {
  position: relative;
  display: block;
  overflow: hidden;
  border-radius: var(--radius);
}

.image {
  display: block;
  inline-size: 100%;
  aspect-ratio: 16 / 9;
  background-color: var(--picks-panel);
  object-fit: cover;
}

.progress {
  position: absolute;
  inset-block-end: 0;
  inset-inline-start: 0;
  block-size: 5px;
  background-color: var(--picks-accent);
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

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
}

.actions :slotted(button) {
  min-block-size: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--picks-accent);
  font-size: 16px;
  text-align: start;
  cursor: pointer;
}

.actions :slotted(button:hover) {
  text-decoration: underline;
  text-underline-offset: 5px;
}
</style>
