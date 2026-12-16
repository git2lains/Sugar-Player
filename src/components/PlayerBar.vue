<template>
  <footer class="player-bar glass-panel-elevated">
    <div class="pb-left" @click="player.showNowPlaying = true">
      <div class="cover-thumb">
        <img v-if="player.currentCover.url" :src="player.currentCover.url" alt="Cover" />
        <span v-else>🎵</span>
      </div>
      <div class="track-info">
        <div class="track-name">{{ player.currentTrack?.title || t.player.noTrack }}</div>
        <div class="track-artist">
          {{ player.currentTrack?.artist || t.player.selectHint }}
        </div>
      </div>
    </div>

    <div class="pb-center">
      <div class="controls-row">
        <button class="ctrl-btn" :title="modeLabel" @click="player.cyclePlayMode()">
          {{ modeIcon }}
        </button>
        <button class="ctrl-btn" @click="player.playPrev()">⏮</button>
        <button class="play-btn" @click="player.togglePlayPause()">
          {{ player.isPlaying ? '⏸' : '▶' }}
        </button>
        <button class="ctrl-btn" @click="player.playNext()">⏭</button>
        <button
          class="ctrl-btn"
          :class="{ 'ctrl-btn--active': settings.desktopLyric.enabled }"
          :title="t.player.desktopLyrics"
          @click="toggleDesktopLyrics"
        >
          词
        </button>
        <button
          v-if="settings.desktopLyric.enabled && settings.desktopLyric.locked"
          class="glass-btn unlock-pill"
          @click="settings.updateDesktopLyric({ locked: false })"
        >
          🔓 {{ t.player.unlockLyrics }}
        </button>
      </div>

      <div class="progress-row">
        <span class="time-text">{{ fmt(player.currentTime) }}</span>
        <input
          type="range"
          class="seek-slider"
          min="0"
          :max="player.duration || 100"
          step="0.2"
          :value="player.currentTime"
          @input="onSeek"
        />
        <span class="time-text">{{ fmt(player.duration) }}</span>
      </div>
    </div>

    <div class="pb-right">
      <div class="vol-wrap hide-sm">
        <span>🔊</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          :value="player.volume"
          @input="onVolume"
        />
      </div>
      <button
        class="glass-btn"
        :title="t.player.queueTitle"
        @click="player.showQueueDrawer = !player.showQueueDrawer"
      >
        📜 <span class="hide-sm">{{ player.queueTracks.length }}</span>
      </button>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const modeIcon = computed(() => {
  switch (player.playMode) {
    case 'list_loop':
      return '🔁';
    case 'no_loop':
      return '⏹️';
    case 'random':
      return '🔀';
    case 'single_loop':
      return '🔂';
  }
});

const modeLabel = computed(() => t.value.player.modes[player.playMode]);

function fmt(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function onSeek(e: Event) {
  player.seekTo(Number((e.target as HTMLInputElement).value));
}

function onVolume(e: Event) {
  player.setVolume(Number((e.target as HTMLInputElement).value));
}

function toggleDesktopLyrics() {
  settings.updateDesktopLyric({ enabled: !settings.desktopLyric.enabled });
}
</script>

<style scoped>
.player-bar {
  display: grid;
  grid-template-columns: 1fr 1.6fr 1fr;
  align-items: center;
  gap: 14px;
  padding: 10px 18px;
}

.pb-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  cursor: pointer;
}

.cover-thumb {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: var(--accent-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid var(--glass-border);
}

.cover-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.track-info {
  min-width: 0;
}

.track-name {
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-artist {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pb-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.controls-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ctrl-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ctrl-btn:hover {
  background: var(--glass-bg-hover);
}

.ctrl-btn--active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 700;
}

.play-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #fff;
  font-size: 16px;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(168, 85, 247, 0.36);
}

.unlock-pill {
  padding: 4px 10px;
  font-size: 11px;
}

.progress-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
}

.seek-slider {
  flex: 1;
  accent-color: var(--accent);
  cursor: pointer;
}

.time-text {
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.pb-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.vol-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 110px;
}

.vol-wrap input {
  width: 100%;
  accent-color: var(--accent);
}

@media (max-width: 780px) {
  .player-bar {
    grid-template-columns: 1fr auto;
    grid-template-rows: auto auto;
    padding: 8px 12px;
  }
  .pb-center {
    grid-column: 1 / -1;
    order: 3;
  }
  .hide-sm {
    display: none;
  }
}
</style>
