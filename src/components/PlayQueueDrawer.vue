<template>
  <transition name="queue-slide">
    <div v-if="player.showQueueDrawer" class="queue-backdrop" @click.self="player.showQueueDrawer = false">
      <aside class="queue-drawer glass-panel-elevated">
        <div class="queue-header">
          <div class="queue-title-row">
            <div>
              <h3>{{ t.player.queueTitle }} ({{ player.queueTracks.length }})</h3>
              <span class="mode-badge">{{ t.player.modes[player.playMode] }}</span>
            </div>
            <button
              class="queue-close-btn"
              :title="t.common.close"
              @click="player.showQueueDrawer = false"
            >
              <SugarIcon name="close" :size="18" />
            </button>
          </div>
          <div class="queue-actions">
            <button class="glass-btn" @click="player.cyclePlayMode()">
              {{ t.player.modes[player.playMode] }}
            </button>
            <button class="glass-btn glass-btn--danger" @click="player.clearQueue()">
              {{ t.player.clearQueue }}
            </button>
          </div>
        </div>

        <div class="queue-list">
          <div
            v-for="(track, idx) in player.queueTracks"
            :key="track.id"
            class="q-item"
            :class="{ 'q-item--active': player.currentTrackId === track.id }"
            @click="player.playTrack(track)"
          >
            <span class="q-idx">{{ idx + 1 }}</span>
            <div class="q-info">
              <div class="q-title">{{ track.title }}</div>
              <div class="q-artist">{{ track.artist }}</div>
            </div>
            <button class="q-del" @click.stop="player.removeFromQueue(track.id)">
              <SugarIcon name="close" :size="14" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
</script>

<style scoped>
.queue-backdrop {
  position: fixed;
  inset: 0;
  z-index: 45;
  background: rgba(2, 6, 23, 0.35);
  display: flex;
  justify-content: flex-end;
  padding: calc(var(--safe-top) + 12px) 14px calc(var(--safe-bottom) + 12px);
}

.queue-drawer {
  width: 100%;
  max-width: 380px;
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 18px;
  gap: 12px;
}

.queue-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.queue-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.queue-header h3 {
  margin: 0;
}

.queue-close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--text-primary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.mode-badge {
  font-size: 12px;
  color: var(--accent);
}

.queue-actions {
  display: flex;
  gap: 8px;
}

.queue-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.q-item {
  display: grid;
  grid-template-columns: 28px 1fr auto;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
}

.q-item:hover {
  background: var(--glass-bg-hover);
}

.q-item--active {
  background: var(--accent-soft);
}

.q-idx {
  font-size: 12px;
  color: var(--text-muted);
}

.q-info {
  min-width: 0;
}

.q-title {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.q-artist {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.q-del {
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.queue-slide-enter-active,
.queue-slide-leave-active {
  transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.queue-slide-enter-active .queue-drawer,
.queue-slide-leave-active .queue-drawer {
  transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease;
}

.queue-slide-enter-from,
.queue-slide-leave-to {
  opacity: 0;
}

.queue-slide-enter-from .queue-drawer,
.queue-slide-leave-to .queue-drawer {
  transform: translate3d(32px, 0, 0);
  opacity: 0.5;
}

@media (max-width: 640px) {
  .queue-slide-enter-from .queue-drawer,
  .queue-slide-leave-to .queue-drawer {
    transform: translate3d(0, 100%, 0);
  }
}
</style>
