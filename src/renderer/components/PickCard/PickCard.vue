<template>
  <article
    class="pick"
    :class="{ lead: isLead, wildcard: pick.isWildcard }"
  >
    <RouterLink
      class="picture"
      :to="watchPath"
      tabindex="-1"
      aria-hidden="true"
    >
      <img
        class="image"
        :src="imageUrl"
        alt=""
        @load="checkImage"
        @error="useSmallImage = true"
      >
    </RouterLink>
    <div class="words">
      <p
        v-if="pick.isWildcard"
        class="label"
      >
        {{ t("Picks.Wildcard label") }}
      </p>
      <p
        v-else-if="pick.isArchive"
        class="label"
      >
        {{ t('Picks.Archive label') }}
      </p>
      <h2 class="pickTitle">
        <RouterLink
          class="titleLink"
          :to="watchPath"
        >
          {{ pick.video.title }}
        </RouterLink>
      </h2>
      <p class="details">
        <I18nT
          keypath="Picks.Details"
          scope="global"
        >
          <template #channel>
            <RouterLink
              class="channel"
              :to="`/channel/${pick.channelId}`"
            >
              {{ pick.video.author }}
            </RouterLink>
          </template>
          <template #minutes>
            {{ Math.max(1, Math.round(pick.video.lengthSeconds / 60)) }}
          </template>
          <template #topic>
            {{ pick.isArchive ? year : topicName }}
          </template>
        </I18nT>
      </p>
      <p class="reason">
        {{ reason }}
      </p>
      <div class="actions">
        <RouterLink
          v-if="isLead"
          class="watch"
          :to="watchPath"
        >
          {{ t('Picks.Watch') }}
        </RouterLink>
        <button
          type="button"
          class="action more"
          :aria-pressed="pick.feedback === 'more'"
          @click="send('more')"
        >
          {{ t('Picks.More like this') }}
        </button>
        <button
          type="button"
          class="action"
          :aria-pressed="pick.feedback === 'less'"
          @click="send('less')"
        >
          {{ t('Picks.Not for me') }}
        </button>
        <button
          type="button"
          class="action quiet"
          @click="send('never-channel')"
        >
          {{ t('Picks.Never this channel') }}
        </button>
      </div>
      <p
        v-if="pick.feedback"
        class="thanks"
        role="status"
      >
        {{ thanks }}
        <button
          v-if="canAddInterest"
          type="button"
          class="action more"
          @click="setInterest(pick.topic, 1)"
        >
          {{ t('Picks.Add to my interests', { topic: topicName }) }}
        </button>
      </p>
    </div>
  </article>
</template>

<script setup>
import { computed, ref } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'

import store from '../../store/index'

import { usePicksSettings } from '../../composables/picks-settings'

const props = defineProps({
  /** @type {import('vue').PropType<import('../../helpers/picks/engine').Pick>} */
  pick: {
    type: Object,
    required: true
  },
  isLead: {
    type: Boolean,
    default: false
  }
})

const { t, locale } = useI18n()
const { interests, setInterest } = usePicksSettings()

const watchPath = computed(() => `/watch/${props.pick.video.videoId}`)
// eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
const topicName = computed(() => props.pick.topic === null ? '' : t(`Picks.Topics.${props.pick.topic}`))
const year = computed(() => new Intl.DateTimeFormat(locale.value, { year: 'numeric' }).format(props.pick.video.published))

const useSmallImage = ref(false)
const imageUrl = computed(() => {
  return `https://i.ytimg.com/vi/${props.pick.video.videoId}/${useSmallImage.value ? 'mqdefault' : 'maxresdefault'}.jpg`
})

/**
 * YouTube answers with a tiny gray picture when a video has no large one.
 * @param {Event} event
 */
function checkImage(event) {
  if (event.target.naturalWidth <= 120) { useSmallImage.value = true }
}

const reason = computed(() => {
  const { reasons } = props.pick
  const sentences = []

  if (props.pick.isArchive) {
    sentences.push(t('Picks.Reasons.archive', { year: year.value }))
  } else if (props.pick.isWildcard) {
    sentences.push(t('Picks.Reasons.outside-interests'))
  } else {
    sentences.push(t('Picks.Reasons.interest', { topic: topicName.value.toLocaleLowerCase(locale.value) }))
  }

  for (const name of ['trusted', 'listed', 'small-creator', 'liked-similar', 'cites-sources', 'channel-standout']) {
    // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
    if (reasons.includes(name)) { sentences.push(t(`Picks.Reasons.${name}`)) }
  }
  return sentences.slice(0, 3).join(' ')
})

const thanks = computed(() => {
  if (props.pick.feedback === 'more') { return t('Picks.More confirmed') }
  return props.pick.isWildcard ? t('Picks.Topic rested') : t('Picks.Less confirmed')
})

const canAddInterest = computed(() => {
  return props.pick.isWildcard && props.pick.feedback === 'more' &&
    !interests.value.some(({ topic }) => topic === props.pick.topic)
})

/**
 * @param {import('../../helpers/picks/engine').FeedbackKind} kind
 */
function send(kind) {
  store.dispatch('sendPickFeedback', { videoId: props.pick.video.videoId, kind })
}
</script>

<style scoped src="./PickCard.css" />
