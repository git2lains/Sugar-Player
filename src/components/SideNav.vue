<template>
  <nav class="side-nav glass-panel">
    <button
      v-for="item in navItems"
      :key="item.id"
      class="nav-item"
      :class="{ 'nav-item--active': player.activeTab === item.id }"
      @click="player.activeTab = item.id"
    >
      <SugarIcon :name="item.icon" :size="17" class="nav-icon" />
      <span class="nav-label">{{ item.label }}</span>
      <span v-if="item.count !== undefined" class="glass-badge nav-count">{{ item.count }}</span>
    </button>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore, type ActiveTab } from '@/stores/playerStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();

type NavIcon = 'music' | 'artist' | 'playlist' | 'equalizer' | 'settings';

const navItems = computed<Array<{ id: ActiveTab; icon: NavIcon; label: string; count?: number }>>(() => [
  { id: 'library', icon: 'music', label: t.value.nav.library, count: player.tracks.length },
  { id: 'artists', icon: 'artist', label: t.value.nav.artists, count: player.artistCache.length },
  { id: 'playlists', icon: 'playlist', label: t.value.nav.playlists, count: player.playlists.length },
  { id: 'equalizer', icon: 'equalizer', label: t.value.nav.equalizer },
  { id: 'settings', icon: 'settings', label: t.value.nav.settings }
]);
</script>

<style scoped>
.side-nav {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 10px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 13px;
  border-radius: 14px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

.nav-item:hover {
  background: var(--glass-bg-hover);
  color: var(--text-primary);
}

.nav-item--active {
  background: var(--accent-soft);
  border-color: var(--glass-border-strong);
  color: var(--text-primary);
  font-weight: 600;
}

.nav-icon {
  opacity: 0.85;
}

.nav-label {
  flex: 1;
}

@media (max-width: 820px) {
  .side-nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 21;
    flex-direction: row;
    justify-content: space-around;
    padding: 6px 4px calc(var(--safe-bottom) + 6px);
    border-radius: 0;
    background: var(--bg-base);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    border: none;
    border-top: 1px solid var(--glass-border);
    box-shadow: none;
  }
  .nav-item {
    flex-direction: column;
    gap: 3px;
    padding: 6px 6px;
    font-size: 11px;
    flex: 1;
    align-items: center;
    border-radius: 10px;
  }
  .nav-count {
    display: none;
  }
}
</style>
