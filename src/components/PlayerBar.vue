<template>
  <footer class="player-bar glass-panel-elevated">
    <div class="pb-left" @click="player.openNowPlaying()">
      <div class="cover-thumb">
        <img v-if="player.currentCover.url" :src="player.currentCover.url" alt="Cover" />
        <SugarIcon v-else name="music" :size="20" class="cover-fallback-icon" />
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
        <button class="ctrl-btn hide-sm" :title="modeLabel" @click="player.cyclePlayMode()">
          <SugarIcon :name="modeIcon" :size="17" />
        </button>
        <button class="ctrl-btn hide-sm" @click="player.playPrev()">
          <SugarIcon name="prev" :size="18" />
        </button>
        <button class="play-btn" @click="player.togglePlayPause()">
          <SugarIcon :name="player.isPlaying ? 'pause' : 'play'" :size="19" />
        </button>
        <button class="ctrl-btn hide-sm" @click="player.playNext()">
          <SugarIcon name="next" :size="18" />
        </button>
        <button
          class="ctrl-btn hide-sm"
          :class="{ 'ctrl-btn--active': settings.desktopLyric.enabled }"
          :title="t.player.desktopLyrics"
          @click="toggleDesktopLyrics"
        >
          <SugarIcon name="lyrics" :size="17" />
        </button>
        <button
          v-if="settings.desktopLyric.enabled && settings.desktopLyric.locked"
          class="glass-btn unlock-pill"
          @click="settings.updateDesktopLyric({ locked: false })"
        >
          <SugarIcon name="unlock" :size="13" />
          <span class="hide-sm">{{ t.player.unlockLyrics }}</span>
        </button>
      </div>

      <div class="progress-row hide-sm">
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
        <SugarIcon name="volume" :size="16" class="vol-icon" />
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
        class="ctrl-btn"
        :title="t.player.queueTitle"
        @click="player.showQueueDrawer = !player.showQueueDrawer"
      >
        <SugarIcon name="queue" :size="19" />
      </button>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const modeIcon = computed<'repeat-all' | 'stop-end' | 'shuffle' | 'repeat-one'>(() => {
  switch (player.playMode) {
    case 'list_loop':
      return 'repeat-all';
    case 'no_loop':
      return 'stop-end';
    case 'random':
      return 'shuffle';
    case 'single_loop':
      return 'repeat-one';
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
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: max(14px, env(safe-area-inset-bottom));
  z-index: 20;
  display: grid;
  grid-template-columns: 1fr 1.6fr 1fr;
  align-items: center;
  gap: 14px;
  padding: 9px 16px;
}

.pb-left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  cursor: pointer;
}

.cover-thumb {
  width: 44px;
  height: 44px;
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

.cover-fallback-icon {
  color: var(--text-secondary);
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.16s ease;
}

.ctrl-btn:hover {
  background: var(--glass-bg-hover);
}

.ctrl-btn--active {
  border-color: var(--glass-border-strong);
  background: var(--accent-soft);
  color: var(--text-primary);
}

.play-btn {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid var(--glass-border-strong);
  background: var(--accent-soft);
  color: var(--text-primary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease, background 0.15s ease;
}

.play-btn:hover {
  transform: scale(1.04);
  background: var(--glass-bg-hover);
}

.unlock-pill {
  padding: 5px 10px;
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
  accent-color: var(--text-primary);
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
  gap: 8px;
}

.vol-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 112px;
}

.vol-icon {
  color: var(--text-secondary);
}

.vol-wrap input {
  width: 100%;
  accent-color: var(--text-primary);
}

@media (max-width: 820px) {
  .player-bar {
    left: 10px;
    right: 10px;
    bottom: calc(64px + max(8px, env(safe-area-inset-bottom)));
    grid-template-columns: 1fr auto auto;
    padding: 8px 12px;
    border-radius: 999px;
    gap: 8px;
  }
  .cover-thumb {
    width: 38px;
    height: 38px;
    border-radius: 50%;
  }
  .pb-center {
    flex-direction: row;
  }
  .play-btn {
    border: none;
    background: transparent;
  }
  .hide-sm {
    display: none;
  }
}
</style>
