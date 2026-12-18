<template>
  <section class="library-view">
    <div class="library-sticky-header">
      <div class="sticky-top-row">
        <button
          v-if="player.tracks.length > 0"
          class="floating-glass-pill shuffle-count-pill"
          :title="t.library.shuffleAll"
          @click="player.shufflePlayAll()"
        >
          <SugarIcon name="shuffle" :size="16" />
          <span>{{ player.filteredTracks.length }}</span>
        </button>
        <div v-else class="floating-glass-pill title-pill">
          <span>{{ t.library.title }}</span>
        </div>

        <div v-if="player.tracks.length > 0" class="floating-glass-pill right-actions-pill">
          <button class="pill-inner-btn" :title="t.library.playAll" @click="playAll">
            <SugarIcon name="play" :size="15" />
            <span class="hide-sm">{{ t.library.playAll }}</span>
          </button>
          <span class="pill-sep"></span>
          <button
            class="pill-inner-btn pill-inner-btn--danger"
            :title="t.library.clearLibrary"
            @click="player.clearLibrary()"
          >
            <SugarIcon name="trash" :size="15" />
          </button>
        </div>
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
      <div class="empty-icon-wrap">
        <SugarIcon name="music" :size="36" />
      </div>
      <h3>{{ t.library.emptyTitle }}</h3>
      <p>{{ t.library.emptyDesc }}</p>
    </div>

    <div v-else-if="player.filteredTracks.length === 0" class="empty-card glass-panel">
      <p>{{ t.library.noSearchMatch }}</p>
    </div>

    <div v-else class="track-list">
      <div
        v-for="track in player.filteredTracks"
        :key="track.id"
        :ref="(el) => observeRowEl(el as HTMLElement | null, track.id)"
        class="track-row"
        :class="{ 'track-row--active': player.currentTrackId === track.id }"
        @click="player.playTrack(track, player.filteredTracks)"
      >
        <!-- Salt-style Rounded Album Thumbnail -->
        <div class="track-thumb">
          <img
            v-if="thumbUrls[track.id] && !failedCovers[track.id]"
            :src="thumbUrls[track.id]"
            loading="lazy"
            alt=""
            @error="failedCovers[track.id] = true"
          />
          <SugarIcon v-else name="music" :size="18" class="thumb-placeholder" />
        </div>

        <div class="track-main">
          <div class="track-title" :class="{ 'track-title--playing': player.currentTrackId === track.id }">
            {{ track.title }}
          </div>
          <div class="track-meta">
            <span>{{ track.artist }} - {{ track.album }}</span>
          </div>
        </div>

        <span class="glass-badge hide-sm" :class="`glass-badge--${track.format}`">
          {{ track.format.toUpperCase() }}
        </span>

        <span class="track-duration hide-sm">{{ formatTime(track.duration) }}</span>

        <div class="track-actions" @click.stop>
          <button
            class="icon-btn"
            :title="t.library.addToPlaylist"
            @click="openPlaylistPicker(track)"
          >
            <SugarIcon name="plus" :size="15" />
          </button>
          <button
            class="icon-btn"
            :title="t.player.moreActions"
            @click="menuTrack = track"
          >
            <SugarIcon name="more-vertical" :size="15" />
          </button>
        </div>
      </div>
    </div>

    <!-- Track Action Sheet Modal (Custom Cover / Custom Lyric / Add Playlist / Remove) -->
    <div v-if="menuTrack" class="modal-backdrop" @click.self="menuTrack = null">
      <div class="modal-card glass-panel-elevated">
        <h3>{{ menuTrack.title }}</h3>
        <p class="modal-sub">{{ menuTrack.artist }} · {{ menuTrack.format.toUpperCase() }}</p>
        <div class="action-sheet-list">
          <button class="glass-btn sheet-item" @click="openPlaylistPickerFromMenu">
            <SugarIcon name="playlist" :size="16" />
            <span>{{ t.library.addToPlaylist }}</span>
          </button>
          <button class="glass-btn sheet-item" @click="triggerCustomCoverFromMenu">
            <SugarIcon name="image" :size="16" />
            <span>{{ t.library.setCustomCover }}</span>
          </button>
          <button class="glass-btn sheet-item" @click="triggerCustomLyricFromMenu">
            <SugarIcon name="text" :size="16" />
            <span>{{ t.library.setCustomLyric }}</span>
          </button>
          <button class="glass-btn glass-btn--danger sheet-item" @click="removeTrackFromMenu">
            <SugarIcon name="trash" :size="16" />
            <span>{{ t.library.removeTrack }}</span>
          </button>
        </div>
        <div class="modal-footer">
          <button class="glass-btn" @click="menuTrack = null">{{ t.common.close }}</button>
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
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import type { Track } from '@/types/music';
import { resolveCachedCoverThumbnail } from '@/services/coverService';
import { hydrateTrackMetadataOnDemand } from '@/services/folderScanner';
import { getSessionAudioFile } from '@/services/storage';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();

const formatOptions = ['all', 'flac', 'opus', 'wav', 'm4a', 'mp3'];
const failedCovers = reactive<Record<string, boolean>>({});
const thumbUrls = reactive<Record<string, string>>({});
const revocableThumbs = new Map<string, string>();
const loadingThumbIds = new Set<string>();
const probedSessionIds = new Set<string>();
const rowElToTrackId = new WeakMap<Element, string>();
let rowObserver: IntersectionObserver | null = null;
let hydrateQueue: string[] = [];
let activeHydrates = 0;

function setThumbUrl(trackId: string, url: string, revoke: boolean): void {
  const prev = revocableThumbs.get(trackId);
  if (prev && prev !== url) {
    URL.revokeObjectURL(prev);
    revocableThumbs.delete(trackId);
  }
  if (revoke) {
    revocableThumbs.set(trackId, url);
  }
  failedCovers[trackId] = false;
  thumbUrls[trackId] = url;
}

async function ensureTrackThumb(track: Track, forceRefresh = false): Promise<void> {
  if (!forceRefresh && (thumbUrls[track.id] || loadingThumbIds.has(track.id))) return;
  loadingThumbIds.add(track.id);
  try {
    const cached = await resolveCachedCoverThumbnail(track);
    if (cached) {
      setThumbUrl(track.id, cached.url, cached.revoke);
      return;
    }
    const sessionFile = getSessionAudioFile(track.id);
    if (
      sessionFile &&
      !probedSessionIds.has(track.id) &&
      (!track.duration || !track.hasEmbeddedCover)
    ) {
      enqueueHydrate(track.id);
    }
  } finally {
    loadingThumbIds.delete(track.id);
  }
}

function enqueueHydrate(trackId: string): void {
  if (probedSessionIds.has(trackId) || hydrateQueue.includes(trackId)) return;
  hydrateQueue.push(trackId);
  drainHydrateQueue();
}

function drainHydrateQueue(): void {
  while (activeHydrates < 2 && hydrateQueue.length > 0) {
    const nextId = hydrateQueue.shift()!;
    const track = player.trackMap.get(nextId);
    if (!track || probedSessionIds.has(nextId)) continue;
    probedSessionIds.add(nextId);
    activeHydrates++;
    void (async () => {
      try {
        const hydrated = await hydrateTrackMetadataOnDemand(track);
        if (
          hydrated.duration !== track.duration ||
          hydrated.hasEmbeddedCover !== track.hasEmbeddedCover ||
          hydrated.title !== track.title ||
          hydrated.bitrate !== track.bitrate ||
          hydrated.sampleRate !== track.sampleRate
        ) {
          player.patchTrackMetadata(track.id, hydrated);
        }
        if (hydrated.hasEmbeddedCover) {
          const cached = await resolveCachedCoverThumbnail(hydrated);
          if (cached) setThumbUrl(hydrated.id, cached.url, cached.revoke);
        }
      } finally {
        activeHydrates--;
        drainHydrateQueue();
      }
    })();
  }
}

function observeRowEl(el: HTMLElement | null, trackId: string): void {
  if (!el) return;
  rowElToTrackId.set(el, trackId);
  if (rowObserver) {
    rowObserver.observe(el);
  } else {
    const tr = player.trackMap.get(trackId);
    if (tr) void ensureTrackThumb(tr);
  }
}

onMounted(() => {
  if (typeof IntersectionObserver !== 'undefined') {
    rowObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = rowElToTrackId.get(entry.target);
          rowObserver?.unobserve(entry.target);
          if (!id) continue;
          const tr = player.trackMap.get(id);
          if (tr) void ensureTrackThumb(tr);
        }
      },
      { rootMargin: '320px 0px' }
    );
  }
  for (const tr of player.filteredTracks.slice(0, 24)) {
    void ensureTrackThumb(tr);
  }
});

watch(
  () => [player.currentTrackId, player.currentCover.url] as const,
  ([trackId]) => {
    if (!trackId) return;
    const tr = player.trackMap.get(trackId);
    if (tr) void ensureTrackThumb(tr, true);
  }
);

onBeforeUnmount(() => {
  rowObserver?.disconnect();
  rowObserver = null;
  hydrateQueue = [];
  for (const url of revocableThumbs.values()) {
    URL.revokeObjectURL(url);
  }
  revocableThumbs.clear();
});
const menuTrack = ref<Track | null>(null);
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

function openPlaylistPickerFromMenu() {
  if (!menuTrack.value) return;
  pickerTrack.value = menuTrack.value;
  menuTrack.value = null;
}

function triggerCustomCoverFromMenu() {
  if (!menuTrack.value) return;
  coverTargetTrack.value = menuTrack.value;
  menuTrack.value = null;
  coverFileInput.value?.click();
}

function triggerCustomLyricFromMenu() {
  if (!menuTrack.value) return;
  lyricTargetTrack.value = menuTrack.value;
  lyricDraft.value = '';
  menuTrack.value = null;
}

async function removeTrackFromMenu() {
  if (!menuTrack.value) return;
  await player.removeTrackFromLibrary(menuTrack.value.id);
  menuTrack.value = null;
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

async function onCustomCoverFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file && coverTargetTrack.value) {
    await player.setCustomCoverForTrack(coverTargetTrack.value.id, file);
  }
  input.value = '';
  coverTargetTrack.value = null;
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
.library-sticky-header {
  position: sticky;
  top: 0;
  z-index: 12;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 10px;
  pointer-events: none;
}

.sticky-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.shuffle-count-pill,
.right-actions-pill,
.title-pill {
  pointer-events: auto;
  height: 38px;
}

.right-actions-pill {
  padding: 4px 10px;
  gap: 6px;
}

.pill-inner-btn {
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  border-radius: 999px;
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.pill-inner-btn:hover {
  background: var(--glass-bg-hover);
}

.pill-inner-btn--danger {
  color: var(--danger);
}

.pill-sep {
  width: 1px;
  height: 14px;
  background: var(--glass-border-strong);
}

.format-filters {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.filter-chip {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.22s cubic-bezier(0.22, 1, 0.36, 1);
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

.empty-icon-wrap {
  width: 64px;
  height: 64px;
  margin: 0 auto 12px;
  border-radius: 18px;
  background: var(--accent-soft);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
}

.track-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.track-row {
  display: grid;
  grid-template-columns: 44px 1fr auto auto auto;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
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

.track-thumb {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: var(--badge-bg);
  border: 1px solid var(--glass-border);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.track-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-placeholder {
  color: var(--text-muted);
}

.track-main {
  min-width: 0;
}

.track-title {
  font-size: 14.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-title--playing {
  color: var(--accent);
}

.track-meta {
  font-size: 12px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.track-duration {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  min-width: 42px;
  text-align: right;
}

.track-actions {
  display: flex;
  gap: 4px;
}

.icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease, color 0.15s ease;
}

.icon-btn:hover {
  background: var(--glass-bg-hover);
  color: var(--text-primary);
}

.action-sheet-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sheet-item {
  justify-content: flex-start;
  width: 100%;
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

@media (max-width: 640px) {
  .track-row {
    grid-template-columns: 44px 1fr auto;
    padding: 7px 6px;
  }
  .hide-sm {
    display: none;
  }
}
</style>
