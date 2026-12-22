<template>
  <main class="page">
    <h1 class="title">
      {{ t('Picks.Library') }}
    </h1>
    <nav
      class="links"
      :aria-label="t('Picks.Library')"
    >
      <RouterLink
        v-for="link in links"
        :key="link.to"
        class="link"
        :to="link.to"
      >
        <FontAwesomeIcon
          class="icon"
          :icon="link.icon"
        />
        {{ link.label }}
      </RouterLink>
    </nav>
  </main>
</template>

<script setup>
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import store from '../../store/index'

const { t } = useI18n()

const links = computed(() => [
  ...(store.getters.getHidePlaylists ? [] : [{ to: '/userplaylists', icon: ['fas', 'list'], label: t('Playlists') }]),
  { to: '/history', icon: ['fas', 'history'], label: t('History.History') },
  { to: '/subscribedchannels', icon: ['fas', 'user-check'], label: t('Channels.Channels') }
])
</script>

<style scoped src="../Picks/Picks.css" />
<style scoped>
.links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
}

.link {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 28px 24px;
  border-radius: var(--radius-large);
  background-color: var(--picks-panel);
  color: inherit;
  font-size: 21px;
  font-weight: 700;
  text-decoration: none;
}

.link:hover {
  background-color: var(--side-nav-hover-color);
}

.icon {
  color: var(--picks-accent);
}
</style>
