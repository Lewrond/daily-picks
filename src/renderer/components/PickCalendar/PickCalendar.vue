<template>
  <section
    class="calendar"
    :aria-label="t('Picks.Previous days')"
  >
    <header class="top">
      <button
        type="button"
        class="arrow"
        :aria-label="t('Picks.Previous month')"
        @click="move(-1)"
      >
        <FontAwesomeIcon
          class="flip"
          :icon="['fas', 'chevron-right']"
        />
      </button>
      <strong
        class="month"
        aria-live="polite"
      >{{ monthName }}</strong>
      <button
        type="button"
        class="arrow"
        :aria-label="t('Picks.Next month')"
        :disabled="isThisMonth"
        @click="move(1)"
      >
        <FontAwesomeIcon :icon="['fas', 'chevron-right']" />
      </button>
    </header>
    <div class="grid">
      <span
        v-for="name in weekdays"
        :key="name"
        class="weekday"
        aria-hidden="true"
      >{{ name }}</span>
      <template
        v-for="(day, index) in days"
        :key="day ?? `empty-${index}`"
      >
        <button
          v-if="day && counts[day]"
          type="button"
          class="day hasPicks"
          :aria-current="day === selected ? 'date' : null"
          :aria-label="t('Picks.Day with picks', { day: fullName(day), count: counts[day] }, counts[day])"
          @click="emit('choose', day)"
        >
          {{ number(day) }}
        </button>
        <span
          v-else
          class="day"
        >{{ day ? number(day) : '' }}</span>
      </template>
    </div>
    <p
      v-if="isLoaded && Object.keys(counts).length === 0"
      class="hint"
    >
      {{ t('Picks.No picks that month') }}
    </p>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

import store from '../../store/index'

import { dayKey, monthWeeks } from '../../helpers/picks/day'

const props = defineProps({
  /** the day on screen, as YYYY-MM-DD */
  selected: {
    type: String,
    required: true
  }
})

const emit = defineEmits(['choose'])

const { t, locale } = useI18n()

const [currentYear, currentMonth] = dayKey(new Date()).split('-').map(Number)
const [selectedYear, selectedMonth] = props.selected.split('-').map(Number)
const shown = ref({ year: selectedYear, month: selectedMonth - 1 })

/** @type {import('vue').Ref<Record<string, number>>} */
const counts = ref({})
const isLoaded = ref(false)

const isThisMonth = computed(() => shown.value.year === currentYear && shown.value.month === currentMonth - 1)

const firstWeekday = computed(() => {
  const info = new Intl.Locale(locale.value)
  return ((info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 1) % 7
})

const days = computed(() => monthWeeks(shown.value.year, shown.value.month, firstWeekday.value).flat())

const monthName = computed(() => {
  return new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' }).format(new Date(shown.value.year, shown.value.month, 1))
})

const weekdays = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { weekday: 'short' })
  // 1 February 2026 was a Sunday
  return Array.from({ length: 7 }, (_, index) => format.format(new Date(2026, 1, 1 + firstWeekday.value + index)))
})

const number = (day) => new Intl.NumberFormat(locale.value).format(Number(day.slice(-2)))
const fullName = (day) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' }).format(new Date(`${day}T12:00:00`))

/**
 * @param {-1 | 1} step
 */
function move(step) {
  const date = new Date(shown.value.year, shown.value.month + step, 1)
  shown.value = { year: date.getFullYear(), month: date.getMonth() }
}

watch(days, async (wanted) => {
  isLoaded.value = false
  const found = await store.dispatch('countPicksOfDays', wanted.filter(Boolean))
  if (wanted === days.value) {
    counts.value = found
    isLoaded.value = true
  }
}, { immediate: true })
</script>

<style scoped>
.calendar {
  box-sizing: border-box;
  inline-size: 100%;
  max-inline-size: 380px;
  padding: var(--space-3);
  border-radius: var(--radius-large);
  background-color: var(--picks-panel);
}

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.month {
  font-size: 19px;
}

.arrow {
  inline-size: 44px;
  block-size: 44px;
  border: 0;
  border-radius: var(--radius);
  background: none;
  color: inherit;
  cursor: pointer;
}

.arrow:disabled {
  opacity: 0.35;
  cursor: default;
}

.flip {
  transform: scaleX(-1);
}

.grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.weekday {
  color: var(--tertiary-text-color);
  font-size: 13px;
  text-align: center;
}

.day {
  display: flex;
  align-items: center;
  justify-content: center;
  min-block-size: 40px;
  color: var(--tertiary-text-color);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}

.hasPicks {
  padding: 0;
  border: 1px solid var(--picks-accent);
  border-radius: var(--radius);
  background: none;
  color: var(--picks-accent);
  font-weight: 700;
  cursor: pointer;
}

.hasPicks:hover,
.hasPicks[aria-current='date'] {
  background-color: var(--picks-accent);
  color: var(--picks-on-accent);
}

.hint {
  margin-block: var(--space-2) 0;
  color: var(--tertiary-text-color);
  font-size: 16px;
}
</style>
