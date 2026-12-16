<template>
  <section class="library-view">
    <div class="view-header">
      <div>
        <h2 class="view-title">{{ t.library.title }}</h2>
        <span class="view-sub">{{ player.filteredTracks.length }} {{ t.library.countSuffix }}</span>
      </div>

      <div class="header-actions">
        <button
          v-if="player.tracks.length > 0"
          class="glass-btn glass-btn--primary"
          @click="playAll"
        >
          ▶ {{ t.library.playAll }}
        </button>
        <button
          v-if="player.tracks.length > 0"
          class="glass-btn"
          @click="player.shufflePlayAll()"
        >
          🔀 {{ t.library.shuffleAll }}
        </button>
        <button
          v-if="player.tracks.length > 0"
          class="glass-btn glass-btn--danger"
          @click="player.clearLibrary()"
        >
          {{ t.library.clearLibrary }}
        </button>
      </div>
    </div>

    <div v-if="player.tracks.length > 0" class="format-filters">
      <button
        v-for="fmt in formatOptions"
        :key="fmt"
        class="filter-chip"
        :class="{ 'filter-chip--active': player.formatFilter === fmt }"
        @click="player.formatFilter = fmt"
      >
        {{ fmt === 'all' ? t.library.formatAll : fmt.toUpperCase() }}
      </button>
    </div>

    <div v-if="player.tracks.length === 0" class="empty-card glass-panel">
      <div class="empty-emoji">🎧</div>
      <h3>{{ t.library.emptyTitle }}</h3>
      <p>{{ t.library.emptyDesc }}</p>
    </div>

    <div v-else-if="player.filteredTracks.length === 0" class="empty-card glass-panel">
      <p>{{ t.library.noSearchMatch }}</p>
    </div>

    <div v-else class="track-list">
      <div
        v-for="(track, index) in player.filteredTracks"
        :key="track.id"
        class="track-row"
        :class="{ 'track-row--active': player.currentTrackId === track.id }"
        @dblclick="player.playTrack(track, player.filteredTracks)"
      >
        <div class="track-idx" @click="player.playTrack(track, player.filteredTracks)">
          <span v-if="player.currentTrackId === track.id && player.isPlaying">🔊</span>
          <span v-else>{{ index + 1 }}</span>
        </div>

        <div class="track-main" @click="player.playTrack(track, player.filteredTracks)">
          <div class="track-title">{{ track.title }}</div>
          <div class="track-meta">{{ track.artist }} · {{ track.album }}</div>
        </div>

        <span class="glass-badge" :class="`glass-badge--${track.format}`">
          {{ track.format.toUpperCase() }}
        </span>

        <span class="track-duration">{{ formatTime(track.duration) }}</span>

        <div class="track-actions">
          <button
            class="icon-btn"
            :title="t.library.addToPlaylist"
            @click.stop="openPlaylistPicker(track)"
          >
            ＋
          </button>
          <button
            class="icon-btn"
            :title="t.library.setCustomCover"
            @click.stop="triggerCustomCover(track)"
          >
            🖼️
          </button>
          <button
            class="icon-btn"
            :title="t.library.setCustomLyric"
            @click.stop="triggerCustomLyric(track)"
          >
            📝
          </button>
        </div>
      </div>
    </div>

    <!-- Add to playlist modal -->
    <div v-if="pickerTrack" class="modal-backdrop" @click.self="pickerTrack = null">
      <div class="modal-card glass-panel-elevated">
        <h3>{{ t.playlists.selectPlaylistModal }}</h3>
        <p class="modal-sub">{{ pickerTrack.title }}</p>
        <div v-if="player.playlists.length === 0" class="modal-empty">
          {{ t.playlists.emptyPlaylists }}
        </div>
        <div class="playlist-pick-list">
          <button
            v-for="pl in player.playlists"
            :key="pl.id"
            class="glass-btn pick-btn"
            @click="addToPlaylist(pl.id)"
          >
            <span>{{ pl.name }}</span>
            <span class="glass-badge">{{ pl.trackIds.length }}</span>
          </button>
        </div>
        <div class="quick-create">
          <input
            v-model="quickPlaylistName"
            class="glass-input"
            :placeholder="t.playlists.namePlaceholder"
            @keyup.enter="createAndAdd"
          />
          <button class="glass-btn glass-btn--primary" @click="createAndAdd">
            {{ t.playlists.createBtn }}
          </button>
        </div>
        <div class="modal-footer">
          <button class="glass-btn" @click="pickerTrack = null">{{ t.common.close }}</button>
        </div>
      </div>
    </div>

    <!-- Custom Lyric Modal -->
    <div v-if="lyricTargetTrack" class="modal-backdrop" @click.self="lyricTargetTrack = null">
      <div class="modal-card glass-panel-elevated">
        <h3>{{ t.player.editCustomLyric }}</h3>
        <p class="modal-sub">{{ lyricTargetTrack.title }}</p>
        <textarea
          v-model="lyricDraft"
          class="glass-input lyric-textarea"
          rows="8"
          :placeholder="t.common.customLyricPlaceholder"
        />
        <label class="file-upload-label glass-btn">
          {{ t.common.uploadLrcFile }}
          <input type="file" accept=".lrc,.txt" hidden @change="onCustomLrcFile" />
        </label>
        <div class="modal-footer">
          <button class="glass-btn" @click="lyricTargetTrack = null">{{ t.common.cancel }}</button>
          <button class="glass-btn glass-btn--primary" @click="saveLyricDraft">{{ t.common.save }}</button>
        </div>
      </div>
    </div>

    <input ref="coverFileInput" type="file" accept="image/*" hidden @change="onCustomCoverFile" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import type { Track } from '@/types/music';

const { t } = useI18n();
const player = usePlayerStore();

const formatOptions = ['all', 'flac', 'opus', 'wav', 'm4a', 'mp3'];
const pickerTrack = ref<Track | null>(null);
const quickPlaylistName = ref('');

const lyricTargetTrack = ref<Track | null>(null);
const lyricDraft = ref('');

const coverTargetTrack = ref<Track | null>(null);
const coverFileInput = ref<HTMLInputElement | null>(null);

function formatTime(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function playAll() {
  const list = player.filteredTracks;
  if (list.length > 0) {
    void player.playTrack(list[0], list);
  }
}

function openPlaylistPicker(track: Track) {
  pickerTrack.value = track;
}

async function addToPlaylist(playlistId: string) {
  if (!pickerTrack.value) return;
  await player.addTrackToPlaylist(playlistId, pickerTrack.value.id);
  player.showToast(t.value.playlists.addedToast);
  pickerTrack.value = null;
}

async function createAndAdd() {
  if (!pickerTrack.value || !quickPlaylistName.value.trim()) return;
  const pl = await player.createPlaylist(quickPlaylistName.value);
  if (pl) {
    await player.addTrackToPlaylist(pl.id, pickerTrack.value.id);
    quickPlaylistName.value = '';
    player.showToast(t.value.playlists.addedToast);
    pickerTrack.value = null;
  }
}

function triggerCustomCover(track: Track) {
  coverTargetTrack.value = track;
  coverFileInput.value?.click();
}

async function onCustomCoverFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && coverTargetTrack.value) {
    await player.setCustomCoverForTrack(coverTargetTrack.value.id, file);
  }
  input.value = '';
  coverTargetTrack.value = null;
}

function triggerCustomLyric(track: Track) {
  lyricTargetTrack.value = track;
  lyricDraft.value = '';
}

async function onCustomLrcFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && lyricTargetTrack.value) {
    const buf = await file.arrayBuffer();
    await player.setCustomLyricsForTrack(lyricTargetTrack.value.id, buf);
    lyricTargetTrack.value = null;
  }
  input.value = '';
}

async function saveLyricDraft() {
  if (!lyricTargetTrack.value || !lyricDraft.value.trim()) return;
  await player.setCustomLyricsForTrack(lyricTargetTrack.value.id, lyricDraft.value);
  lyricTargetTrack.value = null;
}
</script>

<style scoped>
.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}

.view-title {
  margin: 0;
  font-size: 20px;
}

.view-sub {
  font-size: 12.5px;
  color: var(--text-muted);
}

.header-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.format-filters {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.filter-chip {
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.filter-chip--active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--text-primary);
  font-weight: 600;
}

.empty-card {
  padding: 46px 24px;
  text-align: center;
}

.empty-emoji {
  font-size: 42px;
  margin-bottom: 10px;
}

.track-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.track-row {
  display: grid;
  grid-template-columns: 36px 1fr auto auto auto;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid transparent;
  transition: all 0.18s ease;
  cursor: pointer;
}

.track-row:hover {
  background: var(--glass-bg-hover);
  border-color: var(--glass-border);
}

.track-row--active {
  background: var(--accent-soft);
  border-color: var(--glass-border-strong);
}

.track-idx {
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

.track-main {
  min-width: 0;
}

.track-title {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-meta {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-duration {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.track-actions {
  display: flex;
  gap: 4px;
}

.icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.icon-btn:hover {
  background: var(--glass-bg-hover);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.55);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
  padding: 16px;
}

.modal-card {
  width: 100%;
  max-width: 440px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal-card h3 {
  margin: 0;
}

.modal-sub {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.playlist-pick-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
}

.pick-btn {
  justify-content: space-between;
}

.quick-create {
  display: flex;
  gap: 8px;
}

.lyric-textarea {
  resize: vertical;
  font-family: inherit;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
