<template>
  <transition name="np-drawer">
    <div v-if="player.showNowPlaying" class="salt-np-overlay">
      <!-- Diffused Fullscreen Cover Backdrop -->
      <div class="salt-np-backdrop" aria-hidden="true">
        <div
          v-if="player.currentCover.url"
          class="salt-np-cover-blur"
          :style="{ backgroundImage: `url(${player.currentCover.url})` }"
        ></div>
        <div class="salt-np-gradient" :style="backdropGradientStyle"></div>
      </div>

      <div class="salt-np-container">
        <!-- Top Header: Left Collapse, Center 3-Page Tabs (Info | Song | Lyrics), Right Spacer -->
        <header class="salt-np-header">
          <button class="salt-icon-btn" :title="t.common.close" @click="closeNowPlaying">
            <SugarIcon name="chevron-down" :size="20" />
          </button>

          <nav class="salt-top-tabs" aria-label="Now Playing Views">
            <button
              class="salt-top-tab"
              :class="{ 'salt-top-tab--active': player.nowPlayingPage === 0 }"
              @click="selectPage(0)"
            >
              {{ t.player.pageInfo }}
            </button>
            <span class="salt-tab-sep">|</span>
            <button
              class="salt-top-tab"
              :class="{ 'salt-top-tab--active': player.nowPlayingPage === 1 }"
              @click="selectPage(1)"
            >
              {{ t.player.pageSong }}
            </button>
            <span class="salt-tab-sep">|</span>
            <button
              class="salt-top-tab"
              :class="{ 'salt-top-tab--active': player.nowPlayingPage === 2 }"
              @click="selectPage(2)"
            >
              {{ t.player.pageLyrics }}
            </button>
          </nav>

          <div class="salt-header-spacer" aria-hidden="true"></div>
        </header>

        <!-- 3-Pane Horizontal Swipe Stage: Page 0 (File Info) <-> Page 1 (Cover + Sunken Info) <-> Page 2 (Lyrics) -->
        <div
          ref="pagerRef"
          class="salt-pager"
          @touchstart.passive="onTouchStart"
          @touchmove.passive="onTouchMove"
          @touchend.passive="onTouchEnd"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="resetDrag"
        >
          <div class="salt-pager-track" :style="pagerTrackStyle">
            <!-- PAGE 0: Audio File Metadata & Asset Sources -->
            <section class="salt-pane salt-pane-info">
              <div class="salt-info-card">
                <h3 class="salt-info-heading">{{ t.player.fileInfoTitle }}</h3>
                <div v-if="player.currentTrack" class="salt-info-grid">
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.album }}</span>
                    <span class="salt-info-val">{{ player.currentTrack.album || '-' }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.fileFormat }}</span>
                    <span class="salt-info-val">{{ player.currentTrack.format.toUpperCase() }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.bitrate }}</span>
                    <span class="salt-info-val">{{ averageBitrate ? `${averageBitrate} kbps` : '--' }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.sampleRate }}</span>
                    <span class="salt-info-val">{{ formattedSampleRate || '--' }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.durationLabel }}</span>
                    <span class="salt-info-val">{{ fmt(player.duration || player.currentTrack.duration) }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.fileSize }}</span>
                    <span class="salt-info-val">{{ formattedSize }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.coverSource }}</span>
                    <span class="salt-info-val">{{ t.player.sources[player.currentCover.source] }}</span>
                  </div>
                  <div class="salt-info-row">
                    <span class="salt-info-label">{{ t.player.lyricSource }}</span>
                    <span class="salt-info-val">{{ t.player.sources[player.currentLyrics.source] }}</span>
                  </div>
                  <div class="salt-info-row salt-info-row--full">
                    <span class="salt-info-label">{{ t.player.filePath }}</span>
                    <span class="salt-info-val salt-info-path">
                      {{ player.currentTrack.relativePath || player.currentTrack.fileName }}
                    </span>
                  </div>
                </div>
                <p v-else class="salt-info-empty">{{ t.player.noTrack }}</p>
              </div>
            </section>

            <!-- PAGE 1: Cover Floated Up + Track Info, Standalone Tech Tag & Rich Lyric Preview Sunken Below -->
            <section class="salt-pane salt-pane-cover">
              <div class="salt-cover-hero">
                <div class="salt-artwork-wrap">
                  <img
                    v-if="player.currentCover.url"
                    :src="player.currentCover.url"
                    alt="Album Art"
                    class="salt-artwork"
                  />
                  <div v-else class="salt-artwork salt-artwork--empty">
                    <SugarIcon name="music" :size="68" />
                  </div>
                </div>

                <!-- Sunken Song Info Block -->
                <div class="salt-sunken-info">
                  <div class="salt-sunken-head">
                    <h2 class="salt-sunken-title">
                      {{ player.currentTrack?.title || t.player.noTrack }}
                    </h2>
                    <p class="salt-sunken-artist">
                      {{ player.currentTrack?.artist || t.player.selectHint }}
                    </p>
                    <div v-if="techSpecLine" class="salt-tech-tag-row">
                      <span class="salt-tech-pill">{{ techSpecLine }}</span>
                    </div>
                  </div>

                  <div class="salt-mini-lyrics" @click="selectPage(2)">
                    <div class="salt-mini-line--active">
                      {{ player.activeLyricLine?.text || (player.currentLyrics.lines.length ? '...' : t.player.noLyrics) }}
                    </div>
                    <div
                      v-if="player.showLyricTranslation && player.activeLyricLine?.translation"
                      class="salt-mini-line--trans"
                    >
                      {{ player.activeLyricLine.translation }}
                    </div>
                    <div v-if="nextLyricText" class="salt-mini-line--sub">
                      {{ nextLyricText }}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- PAGE 2: Full Scrolling Synced Lyrics -->
            <section class="salt-pane salt-pane-lyrics">
              <div ref="lyricsScrollRef" class="salt-lyrics-scroll">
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
                  <div class="salt-lyric-text">{{ line.text }}</div>
                  <div v-if="player.showLyricTranslation && line.translation" class="salt-lyric-trans">
                    {{ line.translation }}
                  </div>
                </div>

                <div v-if="player.currentLyrics.lines.length > 0" class="salt-lyric-toolbar">
                  <span class="salt-lyric-source">
                    <SugarIcon name="lyrics" :size="13" />
                    {{ t.player.sources[player.currentLyrics.source].toUpperCase() }}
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
                          : player.currentLyrics.hasTranslation && player.showLyricTranslation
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
            </section>
          </div>
        </div>

        <!-- Bottom Player Deck: More Action above Progress, Progress, Transport, 4-Icon Row -->
        <footer class="salt-np-deck">
          <div class="salt-deck-top-row">
            <button
              class="salt-action-btn"
              :class="{ 'salt-action-btn--on': player.showAssetSheet }"
              :title="t.player.moreActions"
              @click="player.showAssetSheet = !player.showAssetSheet"
            >
              <SugarIcon name="more" :size="20" />
            </button>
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
          </div>

          <!-- Click-away backdrop for asset sheet -->
          <div
            v-if="player.showAssetSheet"
            class="salt-sheet-backdrop"
            @click="player.showAssetSheet = false"
          ></div>

          <!-- Floating Asset/Translation Menu -->
          <transition name="sheet-pop">
            <div v-if="player.showAssetSheet" class="salt-asset-sheet glass-panel-elevated">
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
                  class="glass-btn"
                  :class="{ 'glass-btn--primary': player.currentLyrics.hasTranslation && player.showLyricTranslation }"
                  :disabled="player.isTranslatingLyrics"
                  @click="player.translateCurrentLyrics()"
                >
                  <SugarIcon name="translate" :size="15" />
                  <span>
                    {{
                      player.isTranslatingLyrics
                        ? t.player.translating
                        : player.currentLyrics.hasTranslation && player.showLyricTranslation
                          ? t.player.translated
                          : t.player.translateLyrics
                    }}
                  </span>
                </button>
              </div>
            </div>
          </transition>
        </footer>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import SugarNativeAudio from '@/native/sugarNativeAudio';
import { getSessionAudioFile } from '@/services/storage';
import { probeInstantOggBitrate } from '@/utils/audioMetadata';
import { extractCoverPalette, type ExtractedPalette } from '@/utils/colorExtractor';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const pagerRef = ref<HTMLElement | null>(null);
const lyricsScrollRef = ref<HTMLElement | null>(null);

const isDragging = ref(false);
const dragOffsetPx = ref(0);
let startX = 0;
let startY = 0;
let gestureAxis: 'none' | 'x' | 'y' = 'none';

const liveSampleRate = ref<number>(0);
const liveAvgBitrate = ref<number>(0);
const liveInstantBitrate = ref<number>(0);
let audioRefreshTimer: ReturnType<typeof setInterval> | null = null;

function ensurePagerZeroScroll() {
  if (pagerRef.value && pagerRef.value.scrollLeft !== 0) {
    pagerRef.value.scrollLeft = 0;
  }
}

function selectPage(page: 0 | 1 | 2) {
  ensurePagerZeroScroll();
  player.nowPlayingPage = page;
}

function closeNowPlaying() {
  player.showAssetSheet = false;
  player.showNowPlaying = false;
}

const pagerTrackStyle = computed(() => {
  const basePercent = -(player.nowPlayingPage * (100 / 3));
  return {
    transform: `translate3d(calc(${basePercent}% + ${dragOffsetPx.value}px), 0, 0)`,
    transition: isDragging.value ? 'none' : 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)'
  };
});

function beginDrag(x: number, y: number) {
  ensurePagerZeroScroll();
  startX = x;
  startY = y;
  gestureAxis = 'none';
  isDragging.value = false;
  dragOffsetPx.value = 0;
}

function moveDrag(x: number, y: number) {
  const dx = x - startX;
  const dy = y - startY;
  if (gestureAxis === 'none') {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    gestureAxis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
  }
  if (gestureAxis !== 'x') return;

  isDragging.value = true;
  if ((player.nowPlayingPage === 0 && dx > 0) || (player.nowPlayingPage === 2 && dx < 0)) {
    dragOffsetPx.value = dx * 0.28;
  } else {
    dragOffsetPx.value = dx;
  }
}

function endDrag(x: number) {
  if (gestureAxis === 'x') {
    const dx = x - startX;
    const threshold = 48;
    if (dx < -threshold && player.nowPlayingPage < 2) {
      player.nowPlayingPage = (player.nowPlayingPage + 1) as 0 | 1 | 2;
    } else if (dx > threshold && player.nowPlayingPage > 0) {
      player.nowPlayingPage = (player.nowPlayingPage - 1) as 0 | 1 | 2;
    }
  }
  resetDrag();
}

function resetDrag() {
  ensurePagerZeroScroll();
  isDragging.value = false;
  gestureAxis = 'none';
  dragOffsetPx.value = 0;
}

function onTouchStart(e: TouchEvent) {
  const touch = e.touches[0];
  if (touch) beginDrag(touch.clientX, touch.clientY);
}

function onTouchMove(e: TouchEvent) {
  const touch = e.touches[0];
  if (touch) moveDrag(touch.clientX, touch.clientY);
}

function onTouchEnd(e: TouchEvent) {
  const touch = e.changedTouches[0];
  if (touch) endDrag(touch.clientX);
  else resetDrag();
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  beginDrag(e.clientX, e.clientY);
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType === 'touch' || (e.buttons & 1) === 0) return;
  moveDrag(e.clientX, e.clientY);
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  endDrag(e.clientX);
}

async function refreshLiveAudioSpecs() {
  const tr = player.currentTrack;
  if (!tr) {
    liveSampleRate.value = 0;
    liveAvgBitrate.value = 0;
    liveInstantBitrate.value = 0;
    return;
  }

  let sr = tr.sampleRate || 0;
  const dur = player.duration || tr.duration;
  let avg = dur > 0 && tr.size > 0 ? Math.round((tr.size * 8) / (dur * 1000)) : tr.bitrate || 0;
  let instant = 0;

  if (tr.nativeUri) {
    const probed = await SugarNativeAudio.probeAudioTrackSpecs({
      uri: tr.nativeUri,
      position: Math.max(0, player.currentTime)
    }).catch(() => ({} as { sampleRate?: number; bitrate?: number; instantBitrate?: number }));
    if (probed.sampleRate && probed.sampleRate > 0) sr = probed.sampleRate;
    if (!avg && probed.bitrate && probed.bitrate > 0) avg = probed.bitrate;
    if (probed.instantBitrate && probed.instantBitrate > 0) instant = probed.instantBitrate;
  } else {
    const sessionFile = getSessionAudioFile(tr.id);
    if (sessionFile && (tr.format === 'opus' || tr.format === 'ogg') && dur > 0) {
      const oggInstant = await probeInstantOggBitrate(sessionFile, player.currentTime, dur);
      if (oggInstant > 0) instant = oggInstant;
    }
  }

  liveSampleRate.value = sr;
  liveAvgBitrate.value = avg;
  liveInstantBitrate.value = instant || avg;
}

function startAudioSpecRefreshLoop() {
  stopAudioSpecRefreshLoop();
  void refreshLiveAudioSpecs();
  audioRefreshTimer = setInterval(() => {
    void refreshLiveAudioSpecs();
  }, 5000);
}

function stopAudioSpecRefreshLoop() {
  if (audioRefreshTimer) {
    clearInterval(audioRefreshTimer);
    audioRefreshTimer = null;
  }
}

watch(
  () => [player.showNowPlaying, player.currentTrackId],
  ([open]) => {
    if (open) {
      ensurePagerZeroScroll();
      startAudioSpecRefreshLoop();
    } else {
      player.showAssetSheet = false;
      stopAudioSpecRefreshLoop();
    }
  },
  { immediate: true }
);

onUnmounted(() => {
  stopAudioSpecRefreshLoop();
});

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
  background: `radial-gradient(circle at 25% 22%, ${palette.value.primary} 0%, transparent 62%), radial-gradient(circle at 80% 78%, ${palette.value.tertiary} 0%, transparent 65%), linear-gradient(180deg, rgba(8,12,20,0.34) 0%, rgba(8,12,20,0.78) 100%)`
}));

const averageBitrate = computed(() => {
  const tr = player.currentTrack;
  if (!tr) return 0;
  const dur = player.duration || tr.duration;
  if (dur > 0 && tr.size > 0) {
    return Math.round((tr.size * 8) / (dur * 1000));
  }
  if (liveAvgBitrate.value > 0) return liveAvgBitrate.value;
  return tr.bitrate && tr.bitrate > 0 ? tr.bitrate : 0;
});

const effectiveInstantBitrate = computed(() => {
  if (liveInstantBitrate.value > 0) return liveInstantBitrate.value;
  return averageBitrate.value;
});

const formattedSampleRate = computed(() => {
  const sr = liveSampleRate.value || player.currentTrack?.sampleRate || 0;
  if (!sr || sr <= 0) return '';
  const khz = sr / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
});

const formattedSize = computed(() => {
  const bytes = player.currentTrack?.size || 0;
  if (bytes <= 0) return '--';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
});

const techSpecLine = computed(() => {
  const tr = player.currentTrack;
  if (!tr) return '';
  const parts = [tr.format.toUpperCase()];
  if (effectiveInstantBitrate.value > 0) parts.push(`${effectiveInstantBitrate.value} kbps`);
  if (formattedSampleRate.value) parts.push(formattedSampleRate.value);
  return parts.join(' · ');
});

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
      // Scroll ONLY the vertical lyrics list so .salt-pager never scrolls horizontally
      const targetTop = Math.max(0, activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2);
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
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
  player.showAssetSheet = false;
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
  max-width: 980px;
  margin: 0 auto;
  padding: calc(var(--safe-top) + 12px) 0 calc(var(--safe-bottom) + 16px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
}

.salt-np-header {
  display: grid;
  grid-template-columns: 40px 1fr 40px;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  flex-shrink: 0;
}

.salt-header-spacer {
  width: 40px;
}

.salt-top-tabs {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.salt-top-tab {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.48);
  font-size: 13.5px;
  font-weight: 500;
  padding: 6px 4px;
  cursor: pointer;
  transition: color 0.25s cubic-bezier(0.22, 1, 0.36, 1), transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.salt-top-tab--active {
  color: #ffffff;
  font-weight: 600;
  transform: scale(1.04);
}

.salt-tab-sep {
  color: rgba(255, 255, 255, 0.18);
  font-size: 12px;
  user-select: none;
}

.salt-icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(12px);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease;
}

.salt-icon-btn:active {
  transform: scale(0.92);
}

.salt-pager {
  flex: 1;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  overflow-x: clip;
  position: relative;
  touch-action: pan-y;
}

.salt-pager-track {
  display: flex;
  width: 300%;
  height: 100%;
  will-change: transform;
}

.salt-pane {
  flex: 0 0 33.333333%;
  width: 33.333333%;
  max-width: 33.333333%;
  min-width: 0;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 4px 20px;
}

/* PAGE 0: File Info Card */
.salt-pane-info {
  overflow-y: auto;
  justify-content: center;
  align-items: center;
}

.salt-info-card {
  width: 100%;
  max-width: 460px;
  padding: 20px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(18px);
}

.salt-info-heading {
  margin: 0 0 14px;
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
}

.salt-info-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.salt-info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
  font-size: 13px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.salt-info-row--full {
  flex-direction: column;
  gap: 4px;
  border-bottom: none;
  padding-bottom: 0;
}

.salt-info-label {
  color: rgba(255, 255, 255, 0.56);
  flex-shrink: 0;
}

.salt-info-val {
  color: #ffffff;
  font-weight: 500;
  text-align: right;
  word-break: break-all;
}

.salt-info-path {
  text-align: left;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.78);
}

.salt-info-empty {
  margin: 0;
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
}

/* PAGE 1: Floated Cover + Sunken Info + Space-Optimized Lyric Preview */
.salt-pane-cover {
  justify-content: flex-start;
  align-items: center;
  padding-top: 6px;
}

.salt-cover-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 100%;
  max-width: min(360px, 86vw);
  padding: 4px 0 2px;
  gap: 14px;
}

.salt-artwork-wrap {
  width: min(344px, 84vw, 43vh);
  height: min(344px, 84vw, 43vh);
  border-radius: 18px;
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.44);
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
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

.salt-sunken-info {
  flex: 1;
  min-height: 0;
  width: 100%;
  text-align: left;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  gap: 10px;
}

.salt-sunken-head {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.salt-sunken-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.salt-sunken-artist {
  margin: 0;
  font-size: 13.5px;
  color: rgba(241, 245, 249, 0.72);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.salt-tech-tag-row {
  display: flex;
  align-items: center;
  margin-top: 2px;
}

.salt-tech-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: rgba(255, 255, 255, 0.84);
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(12px);
}

.salt-mini-lyrics {
  width: 100%;
  text-align: left;
  cursor: pointer;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.salt-mini-line--active {
  font-size: 15px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.94);
  line-height: 1.45;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.salt-mini-line--trans {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.72);
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.salt-mini-line--sub {
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.48);
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* PAGE 2: Full Lyrics */
.salt-pane-lyrics {
  align-items: center;
}

.salt-lyrics-scroll {
  position: relative;
  width: 100%;
  max-width: 680px;
  height: 100%;
  overflow-y: auto;
  padding: 24px 8px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  mask-image: linear-gradient(180deg, transparent 0%, #000 10%, #000 90%, transparent 100%);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 10%, #000 90%, transparent 100%);
}

.salt-lyric-item {
  padding: 4px 6px;
  color: rgba(255, 255, 255, 0.42);
  font-size: 17px;
  font-weight: 500;
  cursor: pointer;
  transform-origin: left center;
  transition: color 0.34s cubic-bezier(0.22, 1, 0.36, 1), transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), font-size 0.3s cubic-bezier(0.22, 1, 0.36, 1);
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
  transition: background 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.salt-pill-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}

.salt-no-lyrics {
  margin: auto;
  color: rgba(255, 255, 255, 0.65);
  text-align: center;
}

/* Bottom Deck */
.salt-np-deck {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 560px;
  width: 100%;
  padding: 0 20px;
  margin: 0 auto;
  flex-shrink: 0;
}

.salt-deck-top-row {
  display: flex;
  justify-content: flex-end;
  margin-bottom: -4px;
}

.salt-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.salt-slider {
  width: 100%;
  accent-color: #ffffff;
  height: 3px;
  cursor: pointer;
}

.salt-time-row {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.56);
  font-variant-numeric: tabular-nums;
}

.salt-transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 32px;
}

.salt-ctrl-btn {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.88);
  cursor: pointer;
  padding: 8px;
  border-radius: 50%;
  display: inline-flex;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease;
}

.salt-ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.salt-ctrl-btn:active {
  transform: scale(0.9);
}

.salt-play-btn {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(18px);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.22s ease;
}

.salt-play-btn:hover {
  transform: scale(1.05);
  background: rgba(255, 255, 255, 0.24);
}

.salt-play-btn:active {
  transform: scale(0.94);
}

.salt-bottom-actions {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding-bottom: 2px;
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
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, color 0.2s ease;
}

.salt-action-btn:active {
  transform: scale(0.9);
}

.salt-action-btn--on {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.14);
}

.salt-sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 4;
}

.salt-asset-sheet {
  position: absolute;
  bottom: 136px;
  left: 0;
  right: 0;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  z-index: 5;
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

/* Smooth Spring Drawer & Pop Animations */
.np-drawer-enter-active,
.np-drawer-leave-active {
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1);
}

.np-drawer-enter-from,
.np-drawer-leave-to {
  transform: translate3d(0, 100%, 0);
  opacity: 0.4;
}

.sheet-pop-enter-active,
.sheet-pop-leave-active {
  transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
}

.sheet-pop-enter-from,
.sheet-pop-leave-to {
  transform: translateY(12px) scale(0.97);
  opacity: 0;
}
</style>
