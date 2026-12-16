<template>
  <section class="artists-view">
    <div class="view-header">
      <div>
        <h2 class="view-title">{{ t.artists.title }}</h2>
        <span class="view-sub">{{ t.artists.subtitle }}</span>
      </div>
      <button v-if="player.selectedArtist" class="glass-btn" @click="player.selectedArtist = null">
        <SugarIcon name="chevron-left" :size="15" />
        <span>{{ t.artists.backToAll }}</span>
      </button>
    </div>

    <div v-if="player.artistCache.length === 0" class="empty-card glass-panel">
      <p>{{ t.artists.empty }}</p>
    </div>

    <div v-else-if="player.selectedArtist" class="artist-detail">
      <div class="artist-banner glass-panel">
        <div class="artist-avatar">{{ player.selectedArtist.slice(0, 1).toUpperCase() }}</div>
        <div>
          <h3>{{ player.selectedArtist }}</h3>
          <span>{{ activeArtistTracks.length }} {{ t.artists.tracksCount }}</span>
        </div>
        <button
          v-if="activeArtistTracks.length > 0"
          class="glass-btn glass-btn--primary"
          @click="player.playTrack(activeArtistTracks[0], activeArtistTracks)"
        >
          <SugarIcon name="play" :size="14" />
          <span>{{ t.library.playAll }}</span>
        </button>
      </div>

      <div class="track-list">
        <div
          v-for="(track, idx) in activeArtistTracks"
          :key="track.id"
          class="track-row"
          :class="{ 'track-row--active': player.currentTrackId === track.id }"
          @click="player.playTrack(track, activeArtistTracks)"
        >
          <span class="track-idx">{{ idx + 1 }}</span>
          <div class="track-main">
            <div class="track-title">{{ track.title }}</div>
            <div class="track-meta">{{ track.fileName }}</div>
          </div>
          <span class="glass-badge">{{ track.format.toUpperCase() }}</span>
        </div>
      </div>
    </div>

    <div v-else class="artists-grid">
      <button
        v-for="entry in filteredArtists"
        :key="entry.artist"
        class="artist-card glass-panel"
        @click="player.selectedArtist = entry.artist"
      >
        <div class="artist-avatar">{{ entry.artist.slice(0, 1).toUpperCase() }}</div>
        <div class="artist-name">{{ entry.artist }}</div>
        <div class="artist-count">{{ entry.trackIds.length }} {{ t.artists.tracksCount }}</div>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();

const filteredArtists = computed(() => {
  const q = player.searchQuery.trim().toLowerCase();
  if (!q) return player.artistCache;
  return player.artistCache.filter((a) => a.artist.toLowerCase().includes(q));
});

const activeArtistTracks = computed(() => {
  if (!player.selectedArtist) return [];
  const entry = player.artistCache.find((a) => a.artist === player.selectedArtist);
  if (!entry) return [];
  return entry.trackIds
    .map((id) => player.trackMap.get(id))
    .filter((tr): tr is NonNullable<typeof tr> => Boolean(tr));
});
</script>

<style scoped>
.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.view-title {
  margin: 0;
  font-size: 20px;
}

.view-sub {
  font-size: 12.5px;
  color: var(--text-muted);
}

.artists-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 12px;
}

.artist-card {
  padding: 18px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: var(--text-primary);
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.artist-card:hover {
  transform: translateY(-3px);
  border-color: var(--glass-border-strong);
}

.artist-avatar {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #fff;
  font-size: 22px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.artist-name {
  font-size: 14px;
  font-weight: 600;
  text-align: center;
  word-break: break-word;
}

.artist-count {
  font-size: 12px;
  color: var(--text-muted);
}

.artist-banner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  margin-bottom: 14px;
}

.artist-banner h3 {
  margin: 0 0 2px;
}

.artist-banner > div:nth-child(2) {
  flex: 1;
}

.track-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.track-row {
  display: grid;
  grid-template-columns: 34px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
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

.empty-card {
  padding: 36px;
  text-align: center;
}
</style>
