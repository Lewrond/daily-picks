<template>
  <section
    class="next"
    :aria-label="t('Picks.Next pick')"
  >
    <template v-if="pick">
      <p class="label">
        {{ isMusic ? t('Picks.Music.Next') : t('Picks.Next pick') }}
      </p>
      <p class="name">
        {{ pick.video.title }}
      </p>
      <RouterLink
        class="play"
        :to="`/watch/${pick.video.videoId}`"
      >
        {{ t('Picks.Play next') }}
      </RouterLink>
    </template>
    <template v-else>
      <p class="name">
        {{ isMusic ? t('Picks.Music.End') : t('Picks.End of picks') }}
      </p>
      <RouterLink
        class="play"
        :to="isMusic ? '/music' : '/today'"
      >
        {{ isMusic ? t('Picks.Music.Back') : t('Picks.Back to today') }}
      </RouterLink>
    </template>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({
  /** @type {import('vue').PropType<import('../../helpers/picks/engine').Pick | null>} */
  pick: {
    type: Object,
    default: null
  },
  isMusic: {
    type: Boolean,
    default: false
  }
})

const { t } = useI18n()
</script>

<style scoped>
/* Sits on top of the video, so it is dark in both themes */
.next {
  position: absolute;
  inset-block-start: 50%;
  inset-inline: 16px;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  max-inline-size: 460px;
  margin-inline: auto;
  padding: 20px 24px;
  border-radius: 12px;
  background-color: rgb(21 24 28 / 92%);
  color: #f3f5f7;

  /* The player sets its own font */
  font-family: Libron, serif;
  text-align: center;
  transform: translateY(-60%);
}

.next p {
  margin: 0;
}

.label {
  color: #c3c9cf;
  font-size: 16px;
}

.name {
  display: -webkit-box;
  overflow: hidden;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.25;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.play {
  display: flex;
  align-items: center;
  min-block-size: 44px;
  margin-block-start: 4px;
  padding-inline: 28px;
  border-radius: 6px;
  background-color: #86cbd1;
  color: #10181a;
  font-size: 17px;
  font-weight: 700;
  text-decoration: none;
}

.play:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}
</style>
