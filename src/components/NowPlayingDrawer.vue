<template>
  <transition name="slide-up">
    <div v-if="player.showNowPlaying" class="salt-np-overlay">
      <!-- Diffused Salt-Player-style Fullscreen Backdrop -->
      <div class="salt-np-backdrop" aria-hidden="true">
        <div
          v-if="player.currentCover.url"
          class="salt-np-cover-blur"
          :style="{ backgroundImage: `url(${player.currentCover.url})` }"
        ></div>
        <div class="salt-np-gradient" :style="backdropGradientStyle"></div>
      </div>

      <div class="salt-np-container">
        <!-- Top Header: Left Song/Artist, Right Audio Info & Collapse -->
        <header class="salt-np-header">
          <div class="salt-title-group">
            <h2 class="salt-title">{{ player.currentTrack?.title || t.player.noTrack }}</h2>
            <p class="salt-artist">{{ player.currentTrack?.artist || t.player.selectHint }}</p>
          </div>
          <div class="salt-top-right">
            <span v-if="player.currentTrack" class="salt-format-pill">
              {{ player.currentTrack.format.toUpperCase() }}
            </span>
            <button class="salt-icon-btn" :title="t.common.close" @click="player.showNowPlaying = false">
              <SugarIcon name="chevron-down" :size="19" />
            </button>
          </div>
        </header>

        <!-- Center Stage: Cover + Info/Preview Page (0) <-> Swipe to Full Lyrics Page (1) -->
        <div
          class="salt-np-stage"
          @touchstart.passive="onStageTouchStart"
          @touchend.passive="onStageTouchEnd"
          @pointerdown="onStagePointerDown"
          @pointerup="onStagePointerUp"
        >
          <!-- Cover & Info Hero Page (Page 0) -->
          <div v-if="!isLyricsPage" class="salt-cover-hero">
            <div class="salt-artwork-wrap">
              <img
                v-if="player.currentCover.url"
                :src="player.currentCover.url"
                alt="Album Art"
                class="salt-artwork"
              />
              <div v-else class="salt-artwork salt-artwork--empty">
                <SugarIcon name="music" :size="64" />
              </div>
            </div>

            <!-- Salt-style 2-line preview right above progress bar -->
            <div class="salt-mini-lyrics" @click="player.nowPlayingPage = 1">
              <div class="salt-mini-line--active">
                {{ player.activeLyricLine?.text || (player.currentLyrics.lines.length ? '...' : t.player.noLyrics) }}
              </div>
              <div class="salt-mini-line--sub">
                {{ player.activeLyricLine?.translation || nextLyricText || '' }}
              </div>
            </div>
          </div>

          <!-- Full Scrolling Lyrics Page (Page 1, or side-by-side on wide desktop when on Page 0) -->
          <div
            ref="lyricsScrollRef"
            class="salt-lyrics-scroll"
            :class="{ 'salt-lyrics-scroll--desktop-side': !isLyricsPage }"
          >
            <div v-if="player.currentLyrics.lines.length === 0" class="salt-no-lyrics">
              <p>{{ t.player.noLyrics }}</p>
              <div class="salt-empty-lyric-actions">
                <button
                  class="salt-pill-btn"
                  :disabled="player.isTranslatingLyrics"
                  @click="player.rematchOnlineLyrics()"
                >
                  <SugarIcon name="search" :size="14" />
                  <span>{{ player.isTranslatingLyrics ? t.player.translating : t.player.onlineMatchLyrics }}</span>
                </button>
                <label class="salt-pill-btn">
                  <SugarIcon name="text" :size="14" />
                  <span>{{ t.player.editCustomLyric }}</span>
                  <input type="file" accept=".lrc,.txt" hidden @change="onUploadLrc" />
                </label>
              </div>
            </div>
            <div
              v-for="(line, idx) in player.currentLyrics.lines"
              :key="`${idx}-${line.time}`"
              class="salt-lyric-item"
              :class="{ 'salt-lyric-item--active': idx === player.activeLyricIndex }"
              @click="player.seekTo(line.time)"
            >
              <div class="salt-lyric-orig">{{ line.text }}</div>
              <div v-if="line.translation" class="salt-lyric-trans">{{ line.translation }}</div>
            </div>

            <div v-if="player.currentLyrics.lines.length > 0" class="salt-lyric-toolbar">
              <span v-if="player.currentLyrics.source !== 'none'" class="salt-lyric-source">
                <SugarIcon name="lyrics" :size="13" />
                <span>{{ t.player.sources[player.currentLyrics.source] }}</span>
              </span>
              <button
                class="salt-pill-btn"
                :disabled="player.isTranslatingLyrics"
                @click="player.translateCurrentLyrics()"
              >
                <SugarIcon name="translate" :size="13" />
                <span>
                  {{
                    player.isTranslatingLyrics
                      ? t.player.translating
                      : player.currentLyrics.hasTranslation
                        ? t.player.translated
                        : t.player.translateLyrics
                  }}
                </span>
              </button>
              <button
                class="salt-pill-btn"
                :disabled="player.isTranslatingLyrics"
                @click="player.rematchOnlineLyrics()"
              >
                <SugarIcon name="search" :size="13" />
                <span>{{ t.player.onlineMatchLyrics }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Bottom Player Deck: Page Dots, Minimalist Progress, Transport, 5-Icon Bar -->
        <footer class="salt-np-deck">
          <div class="salt-page-dots">
            <button
              class="salt-page-dot"
              :class="{ 'salt-page-dot--active': !isLyricsPage }"
              @click="player.nowPlayingPage = 0"
              aria-label="Cover"
            ></button>
            <button
              class="salt-page-dot"
              :class="{ 'salt-page-dot--active': isLyricsPage }"
              @click="player.nowPlayingPage = 1"
              aria-label="Lyrics"
            ></button>
          </div>
          <div class="salt-progress-wrap">
            <input
              type="range"
              class="salt-slider"
              min="0"
              :max="player.duration || 100"
              step="0.2"
              :value="player.currentTime"
              @input="onSeek"
            />
            <div class="salt-time-row">
              <span>{{ fmt(player.currentTime) }}</span>
              <span>{{ fmt(player.duration) }}</span>
            </div>
          </div>

          <div class="salt-transport">
            <button class="salt-ctrl-btn" @click="player.playPrev()">
              <SugarIcon name="prev" :size="24" />
            </button>
            <button class="salt-play-btn" @click="player.togglePlayPause()">
              <SugarIcon :name="player.isPlaying ? 'pause' : 'play'" :size="26" />
            </button>
            <button class="salt-ctrl-btn" @click="player.playNext()">
              <SugarIcon name="next" :size="24" />
            </button>
          </div>

          <!-- 5-Icon Bottom Action Row (Monochrome SVG, Salt Player layout) -->
          <div class="salt-bottom-actions">
            <button class="salt-action-btn" :title="t.player.modes[player.playMode]" @click="player.cyclePlayMode()">
              <SugarIcon :name="modeIcon" :size="20" />
            </button>
            <button
              class="salt-action-btn"
              :class="{ 'salt-action-btn--on': settings.desktopLyric.enabled }"
              :title="t.player.desktopLyrics"
              @click="settings.updateDesktopLyric({ enabled: !settings.desktopLyric.enabled })"
            >
              <SugarIcon name="lyrics" :size="20" />
            </button>
            <button class="salt-action-btn" :title="t.nav.equalizer" @click="openEqualizer">
              <SugarIcon name="equalizer" :size="20" />
            </button>
            <button
              class="salt-action-btn"
              :title="t.player.queueTitle"
              @click="player.showQueueDrawer = true"
            >
              <SugarIcon name="queue" :size="20" />
            </button>
            <button
              class="salt-action-btn"
              :class="{ 'salt-action-btn--on': showAssetSheet }"
              :title="t.player.moreActions"
              @click="showAssetSheet = !showAssetSheet"
            >
              <SugarIcon name="more" :size="20" />
            </button>
          </div>

          <!-- Floating Asset/Translation Menu -->
          <div v-if="showAssetSheet" class="salt-asset-sheet glass-panel-elevated">
            <div class="sheet-badges">
              <span class="glass-badge">{{ t.player.sources[player.currentCover.source] }}</span>
              <span class="glass-badge">{{ t.player.sources[player.currentLyrics.source] }}</span>
              <button
                v-if="settings.desktopLyric.enabled && settings.desktopLyric.locked"
                class="glass-btn unlock-inline"
                @click="settings.updateDesktopLyric({ locked: false })"
              >
                <SugarIcon name="unlock" :size="13" />
                <span>{{ t.player.unlockLyrics }}</span>
              </button>
            </div>
            <div class="sheet-btns">
              <label class="glass-btn">
                <SugarIcon name="image" :size="15" />
                <span>{{ t.player.uploadCustomCover }}</span>
                <input type="file" accept="image/*" hidden @change="onUploadCover" />
              </label>
              <label class="glass-btn">
                <SugarIcon name="text" :size="15" />
                <span>{{ t.player.editCustomLyric }}</span>
                <input type="file" accept=".lrc,.txt" hidden @change="onUploadLrc" />
              </label>
              <button
                v-if="player.currentLyrics.lines.length > 0"
                class="glass-btn glass-btn--primary"
                :disabled="player.isTranslatingLyrics"
                @click="player.translateCurrentLyrics()"
              >
                <SugarIcon name="translate" :size="15" />
                <span>
                  {{
                    player.isTranslatingLyrics
                      ? t.player.translating
                      : player.currentLyrics.hasTranslation
                        ? t.player.translated
                        : t.player.translateLyrics
                  }}
                </span>
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { extractCoverPalette, type ExtractedPalette } from '@/utils/colorExtractor';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const lyricsScrollRef = ref<HTMLElement | null>(null);
const isLyricsPage = computed(() => player.nowPlayingPage === 1);
const showAssetSheet = ref(false);

let swipeStartX = 0;
let swipeStartY = 0;
let swipeActive = false;

function handleHorizontalSwipe(dx: number, dy: number) {
  if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
    player.nowPlayingPage = player.nowPlayingPage === 0 ? 1 : 0;
  }
}

function onStageTouchStart(e: TouchEvent) {
  const touch = e.touches[0];
  if (!touch) return;
  swipeStartX = touch.clientX;
  swipeStartY = touch.clientY;
  swipeActive = true;
}

function onStageTouchEnd(e: TouchEvent) {
  if (!swipeActive) return;
  swipeActive = false;
  const touch = e.changedTouches[0];
  if (!touch) return;
  handleHorizontalSwipe(touch.clientX - swipeStartX, touch.clientY - swipeStartY);
}

function onStagePointerDown(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  swipeStartX = e.clientX;
  swipeStartY = e.clientY;
  swipeActive = true;
}

function onStagePointerUp(e: PointerEvent) {
  if (e.pointerType === 'touch' || !swipeActive) return;
  swipeActive = false;
  handleHorizontalSwipe(e.clientX - swipeStartX, e.clientY - swipeStartY);
}

const palette = ref<ExtractedPalette>({
  primary: 'rgb(20, 35, 62)',
  secondary: 'rgb(16, 26, 48)',
  tertiary: 'rgb(26, 38, 56)'
});

watch(
  () => player.currentCover.url,
  async (url) => {
    palette.value = await extractCoverPalette(url, 'dark');
  },
  { immediate: true }
);

const backdropGradientStyle = computed(() => ({
  background: `radial-gradient(circle at 25% 22%, ${palette.value.primary} 0%, transparent 62%), radial-gradient(circle at 80% 78%, ${palette.value.tertiary} 0%, transparent 65%), linear-gradient(180deg, rgba(8,12,20,0.38) 0%, rgba(8,12,20,0.78) 100%)`
}));

const nextLyricText = computed(() => {
  const idx = player.activeLyricIndex;
  const lines = player.currentLyrics.lines;
  if (idx >= 0 && idx + 1 < lines.length) return lines[idx + 1].text;
  return '';
});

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

watch(
  () => player.activeLyricIndex,
  (idx) => {
    if (idx < 0 || !lyricsScrollRef.value) return;
    const container = lyricsScrollRef.value;
    const activeEl = container.children[idx] as HTMLElement | undefined;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
);

function fmt(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function onSeek(e: Event) {
  player.seekTo(Number((e.target as HTMLInputElement).value));
}

function openEqualizer() {
  player.showNowPlaying = false;
  player.activeTab = 'equalizer';
}

async function onUploadCover(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && player.currentTrack) {
    await player.setCustomCoverForTrack(player.currentTrack.id, file);
  }
  input.value = '';
}

async function onUploadLrc(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && player.currentTrack) {
    await player.setCustomLyricsForTrack(player.currentTrack.id, await file.arrayBuffer());
  }
  input.value = '';
}
</script>

<style scoped>
.salt-np-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  color: #f8fafc;
  overflow: hidden;
  background: var(--bg-base);
}

.salt-np-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.salt-np-cover-blur {
  position: absolute;
  inset: -16%;
  background-size: cover;
  background-position: center;
  filter: blur(78px) saturate(1.4) brightness(0.56);
  transform: scale(1.22);
  transition: background-image 0.7s ease;
}

.salt-np-gradient {
  position: absolute;
  inset: 0;
}

.salt-np-container {
  position: relative;
  z-index: 1;
  height: 100%;
  max-width: 1040px;
  margin: 0 auto;
  padding: max(20px, env(safe-area-inset-top)) 24px max(22px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
}

.salt-np-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.salt-title-group {
  min-width: 0;
}

.salt-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.salt-artist {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(241, 245, 249, 0.65);
}

.salt-top-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.salt-format-pill {
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: rgba(255, 255, 255, 0.85);
}

.salt-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(12px);
}

.salt-np-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 36px;
  touch-action: pan-y;
}

.salt-page-dots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-bottom: -4px;
}

.salt-page-dot {
  width: 6px;
  height: 6px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.28);
  cursor: pointer;
  transition: width 0.2s ease, background 0.2s ease;
}

.salt-page-dot--active {
  width: 16px;
  background: rgba(255, 255, 255, 0.88);
}

.salt-cover-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  flex: 1;
  max-width: 360px;
}

.salt-artwork-wrap {
  width: min(300px, 68vw);
  height: min(300px, 68vw);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}

.salt-artwork {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.salt-artwork--empty {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
}

.salt-mini-lyrics {
  width: 100%;
  text-align: left;
  cursor: pointer;
  padding: 6px 4px;
}

.salt-mini-line--active {
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
  line-height: 1.45;
}

.salt-mini-line--sub {
  font-size: 13.5px;
  color: rgba(255, 255, 255, 0.54);
  margin-top: 4px;
  line-height: 1.4;
}

.salt-lyrics-scroll {
  flex: 1.2;
  height: 100%;
  overflow-y: auto;
  padding: 24px 8px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  mask-image: linear-gradient(180deg, transparent 0%, #000 10%, #000 90%, transparent 100%);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 10%, #000 90%, transparent 100%);
}

/* Salt Player pure typography lyrics (no heavy box around active line) */
.salt-lyric-item {
  padding: 4px 6px;
  color: rgba(255, 255, 255, 0.42);
  font-size: 17px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.25s ease, transform 0.25s ease, font-size 0.2s ease;
}

.salt-lyric-item:hover {
  color: rgba(255, 255, 255, 0.78);
}

.salt-lyric-item--active {
  color: #ffffff;
  font-size: 21px;
  font-weight: 700;
}

.salt-lyric-trans {
  font-size: 14px;
  font-weight: 400;
  opacity: 0.78;
  margin-top: 4px;
}

.salt-lyric-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.salt-lyric-source {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.56);
  letter-spacing: 0.04em;
  margin-right: 4px;
}

.salt-empty-lyric-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
}

.salt-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(16px);
  color: rgba(255, 255, 255, 0.9);
  font-size: 12px;
  cursor: pointer;
  transition: background 0.18s ease;
}

.salt-pill-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}

.salt-no-lyrics {
  margin: auto;
  color: rgba(255, 255, 255, 0.65);
  text-align: center;
}

.salt-np-deck {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 520px;
  width: 100%;
  margin: 0 auto;
}

.salt-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.salt-slider {
  width: 100%;
  height: 3.5px;
  accent-color: #ffffff;
  cursor: pointer;
}

.salt-time-row {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.6);
  font-variant-numeric: tabular-nums;
}

.salt-transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 42px;
}

.salt-ctrl-btn {
  border: none;
  background: transparent;
  color: #ffffff;
  cursor: pointer;
  padding: 6px;
  opacity: 0.92;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.salt-play-btn {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: #ffffff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.18s ease, transform 0.15s ease;
}

.salt-play-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  transform: scale(1.05);
}

.salt-bottom-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 12px 0;
}

.salt-action-btn {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  cursor: pointer;
  padding: 7px 10px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.salt-action-btn--on {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.14);
}

.salt-asset-sheet {
  position: absolute;
  bottom: 54px;
  left: 0;
  right: 0;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sheet-badges,
.sheet-btns {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.unlock-inline {
  padding: 4px 10px;
  font-size: 11.5px;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.28s ease, opacity 0.24s ease;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(28px);
  opacity: 0;
}

@media (max-width: 820px) {
  .salt-lyrics-scroll--desktop-side {
    display: none;
  }

  .salt-page-dots {
    display: flex;
  }
}
</style>
