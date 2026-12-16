<template>
  <div
    v-if="cfg.enabled"
    class="desktop-lyric-overlay"
    :class="{ 'desktop-lyric-overlay--locked': cfg.locked }"
    :style="overlayStyle"
    @pointerdown="startDrag"
  >
    <div v-if="!cfg.locked" class="dl-toolbar" @pointerdown.stop>
      <span class="dl-hint">{{ t.desktopLyric.dragHint }}</span>
      <div class="dl-btns">
        <button class="dl-mini-btn" :title="t.player.lockLyrics" @click="lockPosition">🔒</button>
        <button class="dl-mini-btn" @click="settings.updateDesktopLyric({ enabled: false })">✕</button>
      </div>
    </div>

    <div class="dl-content" :style="{ fontSize: `${cfg.fontSize}px` }">
      <div class="dl-line" :style="{ color: cfg.highlightColor }">
        {{ player.activeLyricLine?.text || player.currentTrack?.title || t.appName }}
      </div>
      <div
        v-if="player.activeLyricLine?.translation"
        class="dl-trans"
        :style="{ color: cfg.textColor }"
      >
        {{ player.activeLyricLine.translation }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const cfg = computed(() => settings.desktopLyric);

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const overlayStyle = computed(() => {
  const bg = cfg.value.solidBackground
    ? hexToRgba(cfg.value.backgroundColor, cfg.value.backgroundOpacity)
    : `rgba(15, 23, 42, ${cfg.value.backgroundOpacity * 0.45})`;

  return {
    left: `${cfg.value.x}px`,
    top: `${cfg.value.y}px`,
    background: bg,
    backdropFilter: cfg.value.solidBackground ? 'none' : 'blur(16px)'
  };
});

let dragging = false;
let offsetX = 0;
let offsetY = 0;

function startDrag(e: PointerEvent) {
  if (cfg.value.locked) return;
  dragging = true;
  offsetX = e.clientX - cfg.value.x;
  offsetY = e.clientY - cfg.value.y;
  window.addEventListener('pointermove', onDrag);
  window.addEventListener('pointerup', stopDrag);
}

function onDrag(e: PointerEvent) {
  if (!dragging) return;
  const nx = Math.max(8, Math.min(window.innerWidth - 240, e.clientX - offsetX));
  const ny = Math.max(8, Math.min(window.innerHeight - 90, e.clientY - offsetY));
  settings.updateDesktopLyric({ x: nx, y: ny });
}

function stopDrag() {
  dragging = false;
  window.removeEventListener('pointermove', onDrag);
  window.removeEventListener('pointerup', stopDrag);
}

function lockPosition() {
  settings.updateDesktopLyric({ locked: true });
  player.showToast(t.value.desktopLyric.lockedToast);
}

onUnmounted(stopDrag);
</script>

<style scoped>
.desktop-lyric-overlay {
  position: fixed;
  z-index: 80;
  min-width: 280px;
  max-width: min(640px, 90vw);
  padding: 12px 18px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.32);
  cursor: move;
  user-select: none;
  touch-action: none;
}

.desktop-lyric-overlay--locked {
  pointer-events: none;
  border-color: transparent;
  cursor: default;
}

.dl-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.72);
}

.dl-btns {
  display: flex;
  gap: 6px;
}

.dl-mini-btn {
  border: none;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  border-radius: 6px;
  padding: 2px 7px;
  cursor: pointer;
}

.dl-content {
  text-align: center;
  font-weight: 700;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
}

.dl-trans {
  font-size: 0.72em;
  font-weight: 500;
  margin-top: 4px;
}
</style>
