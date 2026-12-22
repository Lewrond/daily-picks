<template>
  <FtPrompt
    :label="title"
    autosize
    @click="close"
  >
    <template v-if="stage === 'ask'">
      <p class="text">
        {{ t('Picks.Check.Question', { count: channels.length }, channels.length) }}
      </p>
      <FtFlexBox>
        <FtButton
          :label="t('Picks.Check.Check them')"
          background-color="var(--accent-color)"
          text-color="var(--text-with-accent-color)"
          @click="check"
        />
        <FtButton
          :label="t('Picks.Check.Keep them all')"
          @click="close"
        />
      </FtFlexBox>
    </template>

    <template v-else-if="stage === 'checking'">
      <p
        class="text"
        role="status"
      >
        {{ t('Picks.Check.Progress', { done, count: channels.length }) }}
      </p>
      <progress
        class="progress"
        :value="done"
        :max="channels.length"
        :aria-label="title"
      />
      <FtFlexBox>
        <FtButton
          :label="t('Picks.Check.Stop')"
          @click="isStopped = true"
        />
      </FtFlexBox>
    </template>

    <template v-else>
      <p class="text">
        {{ mismatches.length === 0 ? t('Picks.Check.All match') : t('Picks.Check.Nothing removed yet') }}
      </p>
      <div
        v-for="group in groups"
        :key="group.id"
        class="group"
      >
        <button
          type="button"
          class="dropdown"
          :aria-expanded="opened.includes(group.id)"
          :aria-controls="`check-${group.id}`"
          @click="toggleGroup(group.id)"
        >
          <span>{{ group.title }}</span>
          <FontAwesomeIcon
            :icon="['fas', opened.includes(group.id) ? 'angle-up' : 'angle-down']"
            aria-hidden="true"
          />
        </button>
        <div
          v-if="opened.includes(group.id)"
          :id="`check-${group.id}`"
          class="list"
        >
          <label class="row all">
            <input
              type="checkbox"
              class="box"
              :checked="group.channels.every(({ id }) => ticked.has(id))"
              @change="tickAll(group.channels, $event.target.checked)"
            >
            <span>{{ t('Picks.Check.Select all') }}</span>
          </label>
          <label
            v-for="channel in group.channels"
            :key="channel.id"
            class="row"
          >
            <input
              type="checkbox"
              class="box"
              :checked="ticked.has(channel.id)"
              @change="tickAll([channel], $event.target.checked)"
            >
            <span class="name">{{ channel.name }}</span>
            <span
              v-if="channel.about"
              class="about"
            >{{ t('Picks.Check.Seems about', { subject: subjectName(channel.about) }) }}</span>
          </label>
        </div>
      </div>
      <FtFlexBox>
        <FtButton
          v-if="ticked.size > 0"
          :label="t('Picks.Check.Remove selected', { count: ticked.size }, ticked.size)"
          background-color="var(--accent-color)"
          text-color="var(--text-with-accent-color)"
          @click="removeTicked"
        />
        <FtButton
          :label="mismatches.length === 0 ? t('Close') : t('Picks.Check.Keep them all')"
          @click="close"
        />
      </FtFlexBox>
    </template>
  </FtPrompt>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

import FtButton from '../FtButton/FtButton.vue'
import FtFlexBox from '../ft-flex-box/ft-flex-box.vue'
import FtPrompt from '../FtPrompt/FtPrompt.vue'

import store from '../../store/index'

import trustedChannels from '../../../../static/trusted-channels.json'
import { usePicksSettings } from '../../composables/picks-settings'
import { getLocalChannelVideos } from '../../helpers/api/local'
import { matchChannel } from '../../helpers/picks/match'
import { getTopic } from '../../helpers/picks/topics'
import { parseYouTubeRSSFeed } from '../../helpers/subscriptions'
import { showToast } from '../../helpers/utils'

const AT_ONCE = 4
const FEED_TIME = 10_000

const props = defineProps({
  /** @type {import('vue').PropType<{ id: string, name: string }[]>} */
  channels: {
    type: Array,
    required: true
  }
})

const emit = defineEmits(['close'])

const { t, locale } = useI18n()
const { interests } = usePicksSettings()

/** @type {import('vue').Ref<'ask' | 'checking' | 'result'>} */
const stage = ref('ask')
const done = ref(0)
const isStopped = ref(false)

/** @type {import('vue').ShallowRef<{ id: string, name: string, result: string, about?: string }[]>} */
const results = shallowRef([])

/** Nothing is ticked beforehand, so nothing can be removed by accident. */
const ticked = ref(new Set())
const opened = ref(['mismatch'])

const title = computed(() => t('Picks.Check.Title'))

const byName = (a, b) => a.name.localeCompare(b.name, locale.value)
const mismatches = computed(() => results.value.filter(({ result }) => result === 'mismatch').toSorted(byName))
const unclear = computed(() => results.value.filter(({ result }) => result === 'unclear').toSorted(byName))

const groups = computed(() => [
  { id: 'mismatch', channels: mismatches.value, title: t('Picks.Check.Do not match', { count: mismatches.value.length }, mismatches.value.length) },
  { id: 'unclear', channels: unclear.value, title: t('Picks.Check.Could not tell', { count: unclear.value.length }, unclear.value.length) }
].filter(({ channels }) => channels.length > 0))

/**
 * @param {string} subject
 */
function subjectName(subject) {
  // eslint-disable-next-line @intlify/vue-i18n/no-dynamic-keys
  return t(getTopic(subject) ? `Picks.Topics.${subject}` : `Picks.Check.Subjects.${subject}`).toLocaleLowerCase(locale.value)
}

/**
 * The feed is small and has the latest 15 videos with their descriptions, but not every channel has one.
 * @param {string} id
 */
async function readVideos(id) {
  const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { signal: AbortSignal.timeout(FEED_TIME) })
  const { videos } = response.ok ? await parseYouTubeRSSFeed(await response.text(), id) : { videos: [] }
  return videos.length > 0 ? videos : ((await getLocalChannelVideos(id))?.videos ?? [])
}

async function check() {
  stage.value = 'checking'
  const wanted = interests.value.map(({ topic }) => topic)
  const known = new Map(trustedChannels.flatMap(({ id, name, topics }) => [[id, topics], [name.toLowerCase(), topics]]))
  const waiting = [...props.channels]
  const found = []

  async function work() {
    while (waiting.length > 0 && !isStopped.value) {
      const { id, name } = waiting.shift()
      const topics = known.get(id) ?? known.get(name.toLowerCase())
      let videos = []

      if (!topics) {
        try {
          videos = await readVideos(id)
        } catch (error) {
          console.error(error)
        }
      }
      found.push({ id, name, ...matchChannel({ name, topics, videos }, wanted) })
      done.value++
    }
  }

  await Promise.all(Array.from({ length: AT_ONCE }, work))
  results.value = found
  stage.value = 'result'
}

/**
 * @param {string} id
 */
function toggleGroup(id) {
  opened.value = opened.value.includes(id) ? opened.value.filter(other => other !== id) : [...opened.value, id]
}

/**
 * @param {{ id: string }[]} channels
 * @param {boolean} isTicked
 */
function tickAll(channels, isTicked) {
  for (const { id } of channels) {
    if (isTicked) { ticked.value.add(id) } else { ticked.value.delete(id) }
  }
}

async function removeTicked() {
  const ids = [...ticked.value]
  for (const channelId of ids) {
    const profileIds = store.getters.getProfileList
      .filter(({ subscriptions }) => subscriptions.some(({ id }) => id === channelId))
      .map(({ _id }) => _id)
    await store.dispatch('removeChannelFromProfiles', { channelId, profileIds })
  }
  showToast(t('Picks.Check.Removed', { count: ids.length }, ids.length))
  emit('close')
}

function close() {
  isStopped.value = true
  emit('close')
}

onBeforeUnmount(() => { isStopped.value = true })
</script>

<style scoped>
.text {
  max-inline-size: 520px;
  margin-inline: auto;
  font-size: 17px;
  line-height: 1.4;
  text-align: center;
}

.progress {
  display: block;
  inline-size: min(420px, 80vi);
  margin-block: 0 16px;
  margin-inline: auto;
  accent-color: var(--picks-accent);
}

.group {
  inline-size: min(560px, 84vi);
  margin-block: 0 12px;
  margin-inline: auto;
  border: 1px solid var(--picks-line);
  border-radius: var(--radius);
}

.dropdown {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  inline-size: 100%;
  min-block-size: 48px;
  padding-inline: 16px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 17px;
  font-weight: 700;
  text-align: start;
  cursor: pointer;
}

.list {
  max-block-size: 42vb;
  overflow-y: auto;
  border-block-start: 1px solid var(--picks-line);
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-block-size: 44px;
  padding-inline: 16px;
  font-size: 16px;
  cursor: pointer;
}

.row:hover {
  background-color: var(--picks-panel);
}

.all {
  border-block-end: 1px solid var(--picks-line);
}

.box {
  flex: none;
  inline-size: 20px;
  block-size: 20px;
  margin: 0;
  accent-color: var(--picks-accent);
}

.name {
  flex: 1;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

.about {
  color: var(--tertiary-text-color);
  font-size: 15px;
  text-align: end;
}
</style>
