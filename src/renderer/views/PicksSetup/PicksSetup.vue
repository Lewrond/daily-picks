<template>
  <main class="page">
    <header>
      <h1 class="title">
        {{ t('Picks.Setup title') }}
      </h1>
      <p class="intro">
        {{ t('Picks.Setup intro') }}
      </p>
    </header>
    <TopicChooser />
    <div class="finish">
      <button
        type="button"
        class="mainButton"
        :disabled="interests.length === 0"
        @click="finish"
      >
        {{ t('Picks.See picks') }}
      </button>
      <span
        v-if="interests.length === 0"
        class="hint"
      >
        {{ t('Picks.Choose at least one') }}
      </span>
    </div>
  </main>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import TopicChooser from '../../components/TopicChooser/TopicChooser.vue'

import store from '../../store/index'

import { usePicksSettings } from '../../composables/picks-settings'

const { t } = useI18n()
const router = useRouter()
const { interests } = usePicksSettings()

async function finish() {
  await store.dispatch('updatePicksSetupDone', true)
  router.push('/today')
}
</script>

<style scoped src="../Picks/Picks.css" />
