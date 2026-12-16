<template>
  <div
    v-if="shouldRenderWebOverlay"
    class="desktop-lyric-overlay"
    :class="{ 'desktop-lyric-overlay--locked': cfg.locked }"
    :style="overlayStyle"
    @pointerdown="startDrag"
  >
    <div v-if="!cfg.locked" class="dl-toolbar" @pointerdown.stop>
      <span class="dl-hint">{{ t.desktopLyric.dragHint }}</span>
      <div class="dl-btns">
        <button class="dl-mini-btn" :title="t.player.lockLyrics" @click="lockPosition">
          <SugarIcon name="lock" :size="12" />
        </button>
        <button class="dl-mini-btn" @click="settings.updateDesktopLyric({ enabled: false })">
          <SugarIcon name="close" :size="12" />
        </button>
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
import { Capacitor } from '@capacitor/core';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const cfg = computed(() => settings.desktopLyric);

// Native Android uses system WindowManager overlay; Electron uses its dedicated transparent window
const shouldRenderWebOverlay = computed(() => {
  if (!cfg.value.enabled) return false;
  if (Capacitor.getPlatform() === 'android') return false;
  if (typeof window !== 'undefined' && (window as unknown as { sugarElectron?: unknown }).sugarElectron) {
    return false;
  }
  return true;
});

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#1a2436').replace('#', '');
  const expanded = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const num = parseInt(expanded, 16);
  if (Number.isNaN(num)) return `rgba(26, 36, 54, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const overlayStyle = computed(() => {
  const alpha = cfg.value.solidBackground
    ? cfg.value.backgroundOpacity
    : cfg.value.backgroundOpacity * 0.65;
  const bg = hexToRgba(cfg.value.backgroundColor, alpha);
  const blur = cfg.value.solidBackground ? 'none' : 'blur(22px) saturate(135%)';

  return {
    left: `${cfg.value.x}px`,
    top: `${cfg.value.y}px`,
    backgroundColor: bg,
    backdropFilter: blur,
    WebkitBackdropFilter: blur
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
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 14px 36px rgba(0, 0, 0, 0.3);
  cursor: move;
  user-select: none;
  touch-action: none;
  transition: background-color 0.15s ease;
}

.desktop-lyric-overlay--locked {
  pointer-events: none;
  border-color: transparent;
  box-shadow: none;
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
  padding: 3px 7px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dl-content {
  text-align: center;
  font-weight: 700;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
}

.dl-trans {
  font-size: 0.72em;
  font-weight: 500;
  margin-top: 4px;
}
</style>
