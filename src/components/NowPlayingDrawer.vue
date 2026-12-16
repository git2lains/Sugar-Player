<template>
  <transition name="slide-up">
    <div v-if="player.showNowPlaying" class="np-overlay glass-panel-elevated">
      <div class="np-header">
        <button class="glass-btn" @click="player.showNowPlaying = false">
          ↓ {{ t.common.close }}
        </button>
        <div class="np-badges">
          <span class="glass-badge">
            {{ t.player.sources[player.currentCover.source] }}
          </span>
          <span class="glass-badge">
            {{ t.player.sources[player.currentLyrics.source] }}
          </span>
        </div>
      </div>

      <div class="np-body">
        <div class="np-cover-col">
          <div class="np-cover-art glass-panel">
            <img v-if="player.currentCover.url" :src="player.currentCover.url" alt="Album Art" />
            <span v-else class="np-cover-fallback">🎶</span>
          </div>
          <h2 class="np-title">{{ player.currentTrack?.title || t.player.noTrack }}</h2>
          <p class="np-artist">{{ player.currentTrack?.artist }}</p>

          <div class="np-asset-actions">
            <label class="glass-btn">
              🖼️ {{ t.player.uploadCustomCover }}
              <input type="file" accept="image/*" hidden @change="onUploadCover" />
            </label>
            <label class="glass-btn">
              📝 {{ t.player.editCustomLyric }}
              <input type="file" accept=".lrc,.txt" hidden @change="onUploadLrc" />
            </label>
            <button
              v-if="player.currentLyrics.lines.length > 0"
              class="glass-btn glass-btn--primary"
              :disabled="player.isTranslatingLyrics"
              @click="player.translateCurrentLyrics()"
            >
              🌐 {{
                player.isTranslatingLyrics
                  ? t.player.translating
                  : player.currentLyrics.hasTranslation
                    ? t.player.translated
                    : t.player.translateLyrics
              }}
            </button>
          </div>
          <div class="priority-hints">
            <div>{{ t.player.lyricPriorityHint }}</div>
            <div>{{ t.player.coverPriorityHint }}</div>
          </div>
        </div>

        <div ref="lyricsScrollRef" class="np-lyrics-col glass-panel">
          <div v-if="player.currentLyrics.lines.length === 0" class="no-lyrics">
            {{ t.player.noLyrics }}
          </div>
          <div
            v-for="(line, idx) in player.currentLyrics.lines"
            :key="`${idx}-${line.time}`"
            class="lyric-line"
            :class="{ 'lyric-line--active': idx === player.activeLyricIndex }"
            @click="player.seekTo(line.time)"
          >
            <div class="lyric-orig">{{ line.text }}</div>
            <div v-if="line.translation" class="lyric-trans">{{ line.translation }}</div>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';

const { t } = useI18n();
const player = usePlayerStore();
const lyricsScrollRef = ref<HTMLElement | null>(null);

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
.np-overlay {
  position: fixed;
  inset: 14px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  padding: 20px;
  gap: 16px;
}

.np-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.np-badges {
  display: flex;
  gap: 8px;
}

.np-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 360px 1fr;
  gap: 24px;
}

.np-cover-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
}

.np-cover-art {
  width: 240px;
  height: 240px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.np-cover-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.np-cover-fallback {
  font-size: 64px;
}

.np-title {
  margin: 6px 0 0;
  font-size: 20px;
}

.np-artist {
  margin: 0;
  color: var(--text-secondary);
}

.np-asset-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 6px;
}

.priority-hints {
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.5;
}

.np-lyrics-col {
  padding: 24px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lyric-line {
  padding: 6px 10px;
  border-radius: 10px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.lyric-line:hover {
  background: var(--glass-bg-hover);
}

.lyric-line--active {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 700;
  background: var(--accent-soft);
}

.lyric-trans {
  font-size: 13px;
  opacity: 0.85;
  margin-top: 3px;
}

.no-lyrics {
  margin: auto;
  color: var(--text-muted);
  text-align: center;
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
  .np-overlay {
    inset: 6px;
    padding: 12px;
  }
  .np-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr;
  }
  .np-cover-art {
    width: 140px;
    height: 140px;
  }
}
</style>
