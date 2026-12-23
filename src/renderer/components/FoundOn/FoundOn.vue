<template>
  <I18nT
    keypath="Picks.New channels.Found on"
    scope="global"
    tag="span"
  >
    <template #site>
      <a
        v-if="source.url"
        class="site"
        :href="source.url"
        target="_blank"
        rel="noopener noreferrer"
      >{{ source.name }}</a>
      <template v-else>
        {{ source.name }}
      </template>
    </template>
  </I18nT>
</template>

<script setup>
import { I18nT } from 'vue-i18n'

defineProps({
  /** @type {import('vue').PropType<{ name: string, url: string | null }>} */
  source: {
    type: Object,
    required: true
  }
})
</script>

<style scoped>
.site {
  color: inherit;
}
</style>
