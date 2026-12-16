<template>
  <section class="playlists-view">
    <div class="view-header">
      <h2 class="view-title">{{ t.playlists.title }}</h2>
      <div class="create-bar">
        <input
          v-model="newName"
          class="glass-input"
          :placeholder="t.playlists.namePlaceholder"
          @keyup.enter="handleCreate"
        />
        <button class="glass-btn glass-btn--primary" @click="handleCreate">
          <SugarIcon name="plus" :size="14" />
          <span>{{ t.playlists.createBtn }}</span>
        </button>
      </div>
    </div>

    <div v-if="player.playlists.length === 0" class="empty-card glass-panel">
      <p>{{ t.playlists.emptyPlaylists }}</p>
    </div>

    <div v-else class="playlist-layout">
      <div class="playlist-sidebar">
        <div
          v-for="pl in player.playlists"
          :key="pl.id"
          class="pl-item glass-panel"
          :class="{ 'pl-item--active': activePlaylist?.id === pl.id }"
          @click="player.selectedPlaylistId = pl.id"
        >
          <div class="pl-info">
            <div class="pl-name">{{ pl.name }}</div>
            <div class="pl-count">{{ pl.trackIds.length }} {{ t.artists.tracksCount }}</div>
          </div>
          <button
            class="icon-btn"
            :title="t.playlists.deletePlaylist"
            @click.stop="player.deletePlaylist(pl.id)"
          >
            <SugarIcon name="trash" :size="15" />
          </button>
        </div>
      </div>

      <div v-if="activePlaylist" class="playlist-content glass-panel">
        <div class="pl-content-header">
          <div>
            <h3>{{ activePlaylist.name }}</h3>
            <span class="view-sub">{{ activeTracks.length }} {{ t.artists.tracksCount }}</span>
          </div>
          <div class="pl-actions">
            <button
              v-if="activeTracks.length > 0"
              class="glass-btn glass-btn--primary"
              @click="player.playTrack(activeTracks[0], activeTracks)"
            >
              <SugarIcon name="play" :size="14" />
              <span>{{ t.library.playAll }}</span>
            </button>
          </div>
        </div>

        <div v-if="activeTracks.length === 0" class="pl-empty">
          {{ t.playlists.emptyTracks }}
        </div>

        <div v-else class="track-list">
          <div
            v-for="(track, idx) in activeTracks"
            :key="track.id"
            class="track-row"
            :class="{ 'track-row--active': player.currentTrackId === track.id }"
            @click="player.playTrack(track, activeTracks)"
          >
            <span class="track-idx">{{ idx + 1 }}</span>
            <div class="track-main">
              <div class="track-title">{{ track.title }}</div>
              <div class="track-meta">{{ track.artist }}</div>
            </div>
            <span class="glass-badge">{{ track.format.toUpperCase() }}</span>
            <button
              class="icon-btn"
              :title="t.library.removeTrack"
              @click.stop="player.removeTrackFromPlaylist(activePlaylist.id, track.id)"
            >
              <SugarIcon name="close" :size="14" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const newName = ref('');

const activePlaylist = computed(() => {
  if (player.playlists.length === 0) return null;
  return (
    player.playlists.find((p) => p.id === player.selectedPlaylistId) || player.playlists[0]
  );
});

const activeTracks = computed(() => {
  if (!activePlaylist.value) return [];
  return activePlaylist.value.trackIds
    .map((id) => player.trackMap.get(id))
    .filter((tr): tr is NonNullable<typeof tr> => Boolean(tr));
});

async function handleCreate() {
  if (!newName.value.trim()) return;
  const created = await player.createPlaylist(newName.value);
  if (created) {
    player.selectedPlaylistId = created.id;
    newName.value = '';
  }
}
</script>

<style scoped>
.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.view-title {
  margin: 0;
  font-size: 20px;
}

.create-bar {
  display: flex;
  gap: 8px;
  min-width: 260px;
}

.playlist-layout {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 14px;
}

.playlist-sidebar {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pl-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  cursor: pointer;
}

.pl-item--active {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.pl-name {
  font-weight: 600;
  font-size: 14px;
}

.pl-count {
  font-size: 12px;
  color: var(--text-muted);
}

.playlist-content {
  padding: 16px;
}

.pl-content-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.pl-content-header h3 {
  margin: 0;
}

.view-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.track-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.track-row {
  display: grid;
  grid-template-columns: 30px 1fr auto auto;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  cursor: pointer;
}

.track-row:hover {
  background: var(--glass-bg-hover);
}

.track-row--active {
  background: var(--accent-soft);
}

.track-title {
  font-weight: 600;
  font-size: 14px;
}

.track-meta {
  font-size: 12px;
  color: var(--text-muted);
}

.icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.empty-card,
.pl-empty {
  padding: 34px;
  text-align: center;
  color: var(--text-secondary);
}

@media (max-width: 760px) {
  .playlist-layout {
    grid-template-columns: 1fr;
  }
}
</style>
