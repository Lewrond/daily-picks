<template>
  <main class="page">
    <header>
      <h1 class="title">
        {{ isPast ? t('Picks.Past title', { date: fullDate }) : t('Picks.Title', { day: dayName }) }}
      </h1>
      <p
        v-if="picks.length > 0"
        class="intro"
      >
        {{ summary }}
      </p>
      <p class="tools">
        <button
          type="button"
          class="textButton"
          :aria-expanded="isCalendarOpen"
          @click="isCalendarOpen = !isCalendarOpen"
        >
          {{ isCalendarOpen ? t('Picks.Hide calendar') : t('Picks.Previous days') }}
        </button>
        <RouterLink
          v-if="isPast"
          class="textButton backLink"
          to="/today"
        >
          {{ t('Picks.Back to today') }}
        </RouterLink>
      </p>
      <PickCalendar
        v-if="isCalendarOpen"
        :key="day"
        :selected="day"
        @choose="chooseDay"
      />
    </header>

    <NewChannels v-if="!isPast" />

    <PinnedVideos v-if="!isPast" />

    <p
      v-if="status === 'stale'"
      class="notice"
      role="status"
    >
      {{ t('Picks.Refresh failed') }}
      <button
        type="button"
        class="textButton"
        @click="load"
      >
        {{ t('Picks.Retry') }}
      </button>
    </p>

    <div
      v-if="status === 'loading'"
      class="message"
      role="status"
    >
      <FtLoader />
      <p>{{ t('Picks.Choosing') }}</p>
      <p class="hint">
        {{ progress }}
      </p>
    </div>

    <div
      v-else-if="status === 'error'"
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

    <template v-else>
      <PickCard
        v-for="(pick, index) in listed"
        :key="pick.video.videoId"
        :pick="pick"
        :is-lead="index === 0"
      />

      <footer
        v-if="!isPast"
        class="ending"
      >
        <p class="endingTitle">
          {{ endingTitle }}
        </p>
        <p
          v-if="isUnlimited && status !== 'short'"
          class="hint"
        >
          <button
            type="button"
            class="mainButton"
            :disabled="isLoadingMore"
            @click="loadMore"
          >
            {{ isLoadingMore ? t('Picks.Choosing') : t('Picks.Load more') }}
          </button>
        </p>
        <p
          v-else
          class="hint"
        >
          {{ t('Picks.More at 4 am') }}
        </p>
      </footer>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import FtLoader from '../../components/FtLoader/FtLoader.vue'
import NewChannels from '../../components/NewChannels/NewChannels.vue'
import PickCalendar from '../../components/PickCalendar/PickCalendar.vue'
import PickCard from '../../components/PickCard/PickCard.vue'
import PinnedVideos from '../../components/PinnedVideos/PinnedVideos.vue'

import store from '../../store/index'

import { dayKey } from '../../helpers/picks/day'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const isCalendarOpen = ref(false)

/** @type {import('vue').ComputedRef<import('../../helpers/picks/engine').Pick[]>} */
const picks = computed(() => store.getters.getTodaysPicks)

/** A pick that is pinned is already at the top of the page. */
const listed = computed(() => {
  const pinned = new Set(isPast.value ? [] : store.getters.getPinnedVideos.map(({ videoId }) => videoId))
  return picks.value.filter(({ video }) => !pinned.has(video.videoId))
})

/** @type {import('vue').ComputedRef<string>} */
const status = computed(() => store.getters.getPicksStatus)

const progress = computed(() => {
  /** @type {{ step: string, count: number } | null} */
  const current = store.getters.getPicksProgress
  if (!current) { return t('Picks.Choosing hint') }

  return current.step === 'videos'
    ? t('Picks.Checking videos', { count: current.count }, current.count)
    : t('Picks.Reading channels', { count: current.count }, current.count)
})

const isUnlimited = computed(() => store.getters.getPicksDailyLimit === 0)

const isPast = computed(() => status.value === 'past')

/** @type {import('vue').ComputedRef<string>} */
const day = computed(() => store.getters.getPicksDay ?? dayKey(new Date()))

// Noon avoids the date slipping to a neighbouring day
const date = computed(() => new Date(`${day.value}T12:00:00`))
const dayName = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(date.value))
const fullDate = computed(() => new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long' }).format(date.value))

const summary = computed(() => {
  const minutes = Math.round(picks.value.reduce((total, { video }) => total + video.lengthSeconds, 0) / 60)
  return t('Picks.Summary', { count: picks.value.length, minutes }, picks.value.length)
})

const endingTitle = computed(() => {
  if (status.value !== 'short') { return t('Picks.End of picks') }
  return picks.value.length === 0
    ? t('Picks.Nothing good enough')
    : t('Picks.Only so many were good enough', { count: picks.value.length }, picks.value.length)
})

/** Shows the day in the address, or else today. */
async function load() {
  const wanted = route.query.day
  if (typeof wanted === 'string' && wanted !== dayKey(new Date()) && await store.dispatch('loadPicksOfDay', wanted)) { return }

  await store.dispatch('loadTodaysPicks')
}

/**
 * @param {string} chosen
 */
function chooseDay(chosen) {
  isCalendarOpen.value = false
  router.push(chosen === dayKey(new Date()) ? '/today' : { path: '/today', query: { day: chosen } })
}

watch(() => route.query.day, () => {
  if (route.path === '/today') { load() }
})

const isLoadingMore = ref(false)

async function loadMore() {
  isLoadingMore.value = true
  try {
    await store.dispatch('loadMorePicks')
  } finally {
    isLoadingMore.value = false
  }
}

onMounted(async () => {
  if (!store.getters.getPicksSetupDone) {
    router.replace('/setup')
    return
  }

  await load()
  if (status.value === 'setup') { router.replace('/setup') }
})
</script>

<style scoped src="./Picks.css" />
