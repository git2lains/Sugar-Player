import { defineStore } from 'pinia';
import type {
  ArtistCacheEntry,
  CoverResult,
  LyricsResult,
  PlayMode,
  Playlist,
  Track
} from '@/types/music';
import { buildArtistCacheEntries, cleanTrackTitle } from '@/utils/artistParser';
import { fuzzySearchTracks } from '@/utils/fuzzySearch';
import { findActiveLyricIndex } from '@/utils/lrcParser';
import { unbiasedShuffle } from '@/utils/shuffle';
import { audioEngine } from '@/services/audioEngine';
import { resolveCoverForTrack, saveCustomCover } from '@/services/coverService';
import { hydrateTrackMetadataOnDemand } from '@/services/folderScanner';
import {
  fetchNeteaseLyrics,
  resolveLyricsForTrack,
  saveCustomLyrics,
  translateAndCacheLyrics
} from '@/services/lyricsService';
import {
  idbSet,
  loadArtistCache,
  loadPlaylistsFromCache,
  loadTracksFromCache,
  saveArtistCache,
  savePlaylistsToCache,
  saveTracksToCache
} from '@/services/storage';
import { mergeTranslatedLyrics, parseLrc } from '@/utils/lrcParser';
import { useSettingsStore } from './settingsStore';

export type ActiveTab = 'library' | 'artists' | 'playlists' | 'equalizer' | 'settings';

export const usePlayerStore = defineStore('player', {
  state: () => ({
    activeTab: 'library' as ActiveTab,
    tracks: [] as Track[],
    artistCache: [] as ArtistCacheEntry[],
    playlists: [] as Playlist[],
    queueTrackIds: [] as string[],
    originalQueueIds: [] as string[],
    currentTrackId: null as string | null,
    playMode: 'list_loop' as PlayMode,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    searchQuery: '',
    formatFilter: 'all' as string,
    selectedArtist: null as string | null,
    selectedPlaylistId: null as string | null,
    showNowPlaying: false,
    nowPlayingPage: 1 as 0 | 1 | 2,
    showAssetSheet: false,
    showQueueDrawer: false,
    pendingOpusTrack: null as Track | null,
    currentLyrics: {
      source: 'none',
      rawLrc: '',
      lines: [],
      hasTranslation: false
    } as LyricsResult,
    currentCover: {
      source: 'none',
      url: ''
    } as CoverResult,
    isTranslatingLyrics: false,
    showLyricTranslation: true,
    lastSyncedLyricKey: '',
    playSeq: 0,
    toastMessage: ''
  }),

  getters: {
    trackMap(state): Map<string, Track> {
      const m = new Map<string, Track>();
      for (const t of state.tracks) m.set(t.id, t);
      return m;
    },
    currentTrack(state): Track | null {
      if (!state.currentTrackId) return null;
      return state.tracks.find((t) => t.id === state.currentTrackId) ?? null;
    },
    filteredTracks(state): Track[] {
      let base = state.tracks;
      if (state.formatFilter !== 'all') {
        base = base.filter((t) => t.format === state.formatFilter);
      }
      if (state.searchQuery.trim()) {
        base = fuzzySearchTracks(base, state.searchQuery);
      }
      return base;
    },
    queueTracks(state): Track[] {
      const map = new Map(state.tracks.map((t) => [t.id, t]));
      return state.queueTrackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
    },
    activeLyricIndex(state): number {
      return findActiveLyricIndex(state.currentLyrics.lines, state.currentTime);
    },
    activeLyricLine(state) {
      const idx = findActiveLyricIndex(state.currentLyrics.lines, state.currentTime);
      return idx >= 0 ? state.currentLyrics.lines[idx] : null;
    }
  },

  actions: {
    async init(): Promise<void> {
      const [tracks, artists, playlists] = await Promise.all([
        loadTracksFromCache(),
        loadArtistCache(),
        loadPlaylistsFromCache()
      ]);
      let cleanedAnyTitle = false;
      for (const tr of tracks) {
        const cleaned = cleanTrackTitle(tr.title);
        if (cleaned && cleaned !== tr.title) {
          tr.title = cleaned;
          cleanedAnyTitle = true;
        }
      }
      this.tracks = tracks;
      if (cleanedAnyTitle) {
        void saveTracksToCache(tracks);
      }
      this.artistCache = artists.length > 0 ? artists : buildArtistCacheEntries(tracks);
      if (tracks.length > 0 && artists.length === 0) {
        void saveArtistCache(this.artistCache);
      }
      this.playlists = playlists;
      this.queueTrackIds = tracks.map((t) => t.id);
      this.originalQueueIds = this.queueTrackIds.slice();

      audioEngine.init({
        onTimeUpdate: (time, dur) => {
          this.currentTime = time;
          if (dur > 0 && Number.isFinite(dur)) {
            this.duration = dur;
            const cur = this.currentTrack;
            if (cur && (!cur.duration || Math.abs(cur.duration - dur) > 1)) {
              cur.duration = dur;
              if (!cur.bitrate && cur.size > 0) {
                cur.bitrate = Math.round((cur.size * 8) / (dur * 1000));
              }
              void saveTracksToCache(this.tracks);
            }
          }
          this.syncSystemLyric();
        },
        onEnded: () => {
          void this.handleTrackEnded();
        },
        onPlayStateChange: (playing) => {
          this.isPlaying = playing;
        },
        onNext: () => {
          void this.playNext();
        },
        onPrev: () => {
          void this.playPrev();
        },
        onOpusNeedsFfmpeg: (track) => {
          this.pendingOpusTrack = track;
        },
        onOverlayEvent: (action) => {
          const settings = useSettingsStore();
          if (action === 'locked') settings.updateDesktopLyric({ locked: true });
          else if (action === 'unlocked') settings.updateDesktopLyric({ locked: false });
          else if (action === 'closed') settings.updateDesktopLyric({ enabled: false });
        },
        onError: (msg) => {
          this.showToast(msg);
        }
      });
      audioEngine.setVolume(this.volume);
    },

    showToast(msg: string): void {
      this.toastMessage = msg;
      setTimeout(() => {
        if (this.toastMessage === msg) this.toastMessage = '';
      }, 3200);
    },

    async mergeImportedTracks(newTracks: Track[]): Promise<void> {
      const existingMap = new Map(this.tracks.map((t) => [t.id, t]));
      for (const t of newTracks) {
        existingMap.set(t.id, t);
      }
      this.tracks = Array.from(existingMap.values());
      await saveTracksToCache(this.tracks);

      // Rebuild and cache artist groupings on device
      this.artistCache = buildArtistCacheEntries(this.tracks);
      await saveArtistCache(this.artistCache);

      if (this.queueTrackIds.length === 0) {
        this.queueTrackIds = this.tracks.map((t) => t.id);
        this.originalQueueIds = this.queueTrackIds.slice();
      }
    },

    async replaceLibraryTracks(newTracks: Track[]): Promise<void> {
      this.tracks = newTracks;
      await saveTracksToCache(this.tracks);
      this.artistCache = buildArtistCacheEntries(this.tracks);
      await saveArtistCache(this.artistCache);
      const ids = this.tracks.map((t) => t.id);
      this.originalQueueIds = ids.slice();
      this.queueTrackIds = this.playMode === 'random' ? unbiasedShuffle(ids) : ids.slice();
    },

    openNowPlaying(): void {
      this.nowPlayingPage = 1;
      this.showAssetSheet = false;
      this.showNowPlaying = true;
    },

    handleBackNavigation(): boolean {
      if (this.pendingOpusTrack) {
        this.pendingOpusTrack = null;
        return true;
      }
      if (this.showQueueDrawer) {
        this.showQueueDrawer = false;
        return true;
      }
      if (this.showAssetSheet) {
        this.showAssetSheet = false;
        return true;
      }
      if (this.showNowPlaying) {
        // Triggering Android Back from Info, Cover, or Lyrics returns to Music List
        this.showNowPlaying = false;
        this.showAssetSheet = false;
        this.nowPlayingPage = 1;
        this.activeTab = 'library';
        return true;
      }
      if (this.selectedArtist) {
        this.selectedArtist = null;
        return true;
      }
      if (this.activeTab !== 'library') {
        this.activeTab = 'library';
        return true;
      }
      return false;
    },

    patchTrackMetadata(trackId: string, updated: Track): void {
      const idx = this.tracks.findIndex((t) => t.id === trackId);
      if (idx >= 0) {
        this.tracks[idx] = updated;
        void saveTracksToCache(this.tracks);
      }
    },

    async removeTrackFromLibrary(trackId: string): Promise<void> {
      if (this.currentTrackId === trackId) {
        audioEngine.pause();
        this.currentTrackId = null;
        this.isPlaying = false;
      }
      this.tracks = this.tracks.filter((t) => t.id !== trackId);
      this.queueTrackIds = this.queueTrackIds.filter((id) => id !== trackId);
      this.originalQueueIds = this.originalQueueIds.filter((id) => id !== trackId);
      this.artistCache = buildArtistCacheEntries(this.tracks);
      await Promise.all([saveTracksToCache(this.tracks), saveArtistCache(this.artistCache)]);
    },

    async clearLibrary(): Promise<void> {
      audioEngine.pause();
      this.tracks = [];
      this.artistCache = [];
      this.queueTrackIds = [];
      this.originalQueueIds = [];
      this.currentTrackId = null;
      this.isPlaying = false;
      await Promise.all([saveTracksToCache([]), saveArtistCache([])]);
    },

    async playTrack(track: Track, customList?: Track[]): Promise<void> {
      const settings = useSettingsStore();
      const seq = ++this.playSeq;

      if (customList) {
        const ids = customList.map((t) => t.id);
        this.originalQueueIds = ids.slice();
        this.queueTrackIds =
          this.playMode === 'random' ? unbiasedShuffle(ids, track.id) : ids.slice();
      } else if (!this.queueTrackIds.includes(track.id)) {
        this.queueTrackIds.push(track.id);
        this.originalQueueIds.push(track.id);
      }

      this.currentTrackId = track.id;
      this.currentTime = 0;
      this.duration = track.duration || 0;

      // Resolve cover & lyrics in parallel, guarded by playSeq
      void this.refreshTrackAssets(track, seq);

      try {
        const started = await audioEngine.loadAndPlay(track, settings.simulateIosOpusCheck);
        if (started && seq === this.playSeq) {
          this.isPlaying = true;
        }
      } catch {
        // Handled cleanly via audioEngine error/abort guards
      }
    },

    async refreshTrackAssets(track: Track, expectedSeq?: number): Promise<void> {
      const settings = useSettingsStore();
      const seq = expectedSeq ?? this.playSeq;

      // Lazily extract full embedded lyrics & cover (supports >4MB OpusTags and Android nativeUri)
      const hydrated = await hydrateTrackMetadataOnDemand(track);
      if (seq !== this.playSeq || this.currentTrackId !== track.id) return;

      if (
        hydrated.title !== track.title ||
        hydrated.duration !== track.duration ||
        hydrated.embeddedLyrics !== track.embeddedLyrics ||
        hydrated.hasEmbeddedCover !== track.hasEmbeddedCover ||
        hydrated.sampleRate !== track.sampleRate ||
        hydrated.bitrate !== track.bitrate
      ) {
        this.patchTrackMetadata(track.id, hydrated);
      }

      const [coverRes, lyricRes] = await Promise.all([
        resolveCoverForTrack(hydrated, settings.neteaseApiBase),
        resolveLyricsForTrack(hydrated, settings.neteaseApiBase)
      ]);

      if (seq !== this.playSeq || this.currentTrackId !== hydrated.id) {
        if (coverRes.revokeOnUnmount && coverRes.url) {
          URL.revokeObjectURL(coverRes.url);
        }
        return;
      }

      if (this.currentCover.revokeOnUnmount && this.currentCover.url) {
        URL.revokeObjectURL(this.currentCover.url);
      }
      this.currentCover = coverRes;
      this.currentLyrics = lyricRes;
      this.showLyricTranslation = true;
      audioEngine.updateCoverForSystemMedia(coverRes.url);
      this.syncSystemLyric(true);
    },

    async rematchOnlineLyrics(): Promise<void> {
      if (!this.currentTrack) return;
      const settings = useSettingsStore();
      this.isTranslatingLyrics = true;
      try {
        const res = await fetchNeteaseLyrics(
          this.currentTrack.title,
          this.currentTrack.artist,
          settings.neteaseApiBase
        );
        if (!res || !res.lrc) {
          this.showToast('未匹配到在线歌词');
          return;
        }
        await idbSet('online_lyrics_cache', this.currentTrack.id, {
          rawLrc: res.lrc,
          tlyric: res.tlyric,
          neteaseId: res.neteaseId,
          updatedAt: Date.now()
        });
        if (res.tlyric) {
          await idbSet('lyrics_translation_cache', this.currentTrack.id, res.tlyric);
        }
        const baseLines = parseLrc(res.lrc);
        const lines = res.tlyric ? mergeTranslatedLyrics(baseLines, res.tlyric) : baseLines;
        this.currentLyrics = {
          source: 'online',
          rawLrc: res.lrc,
          lines,
          hasTranslation: lines.some((l) => Boolean(l.translation)),
          neteaseId: res.neteaseId
        };
        this.showLyricTranslation = true;
        this.syncSystemLyric(true);
      } finally {
        this.isTranslatingLyrics = false;
      }
    },

    syncSystemLyric(force = false): void {
      const settings = useSettingsStore();
      const line = this.activeLyricLine;
      const text = line?.text || this.currentTrack?.title || '';
      const trans = this.showLyricTranslation ? line?.translation : undefined;
      const key = `${text}::${trans || ''}`;
      if (!force && key === this.lastSyncedLyricKey) return;
      this.lastSyncedLyricKey = key;
      void audioEngine.updateSystemLyric(text, trans, settings.desktopLyric);
    },

    async togglePlayPause(): Promise<void> {
      if (!this.currentTrack) {
        if (this.tracks.length > 0) {
          await this.playTrack(this.tracks[0], this.tracks);
        }
        return;
      }
      if (this.isPlaying) {
        audioEngine.pause();
      } else {
        await audioEngine.play();
      }
    },

    async handleTrackEnded(): Promise<void> {
      if (this.playMode === 'single_loop' && this.currentTrack) {
        audioEngine.seek(0);
        await audioEngine.play();
        return;
      }

      if (this.queueTrackIds.length === 0 || !this.currentTrackId) return;
      const idx = this.queueTrackIds.indexOf(this.currentTrackId);

      if (this.playMode === 'no_loop') {
        if (idx >= 0 && idx + 1 < this.queueTrackIds.length) {
          const nextId = this.queueTrackIds[idx + 1];
          const nextTrack = this.tracks.find((t) => t.id === nextId);
          if (nextTrack) await this.playTrack(nextTrack);
        } else {
          // Stop cleanly when reaching end of playlist
          this.isPlaying = false;
        }
        return;
      }

      await this.playNext();
    },

    async playNext(): Promise<void> {
      if (this.queueTrackIds.length === 0) return;
      const idx = this.currentTrackId ? this.queueTrackIds.indexOf(this.currentTrackId) : -1;
      const nextIdx = idx < 0 ? 0 : (idx + 1) % this.queueTrackIds.length;
      const nextTrack = this.tracks.find((t) => t.id === this.queueTrackIds[nextIdx]);
      if (nextTrack) {
        await this.playTrack(nextTrack);
      }
    },

    async playPrev(): Promise<void> {
      if (this.queueTrackIds.length === 0) return;
      if (this.currentTime > 4) {
        audioEngine.seek(0);
        return;
      }
      const idx = this.currentTrackId ? this.queueTrackIds.indexOf(this.currentTrackId) : 0;
      const prevIdx = (idx - 1 + this.queueTrackIds.length) % this.queueTrackIds.length;
      const prevTrack = this.tracks.find((t) => t.id === this.queueTrackIds[prevIdx]);
      if (prevTrack) {
        await this.playTrack(prevTrack);
      }
    },

    cyclePlayMode(): void {
      const order: PlayMode[] = ['list_loop', 'no_loop', 'random', 'single_loop'];
      const next = order[(order.indexOf(this.playMode) + 1) % order.length];
      this.setPlayMode(next);
    },

    setPlayMode(mode: PlayMode): void {
      this.playMode = mode;
      if (mode === 'random') {
        const base = this.originalQueueIds.length ? this.originalQueueIds : this.queueTrackIds;
        this.queueTrackIds = unbiasedShuffle(base, this.currentTrackId ?? undefined);
      } else if (this.originalQueueIds.length > 0) {
        this.queueTrackIds = this.originalQueueIds.slice();
      }
    },

    async shufflePlayAll(): Promise<void> {
      if (this.tracks.length === 0) return;
      this.playMode = 'random';
      const ids = this.tracks.map((t) => t.id);
      this.originalQueueIds = ids.slice();
      this.queueTrackIds = unbiasedShuffle(ids);
      const first = this.tracks.find((t) => t.id === this.queueTrackIds[0]);
      if (first) await this.playTrack(first);
    },

    seekTo(sec: number): void {
      audioEngine.seek(sec);
      this.currentTime = sec;
    },

    setVolume(vol: number): void {
      this.volume = vol;
      audioEngine.setVolume(vol);
    },

    removeFromQueue(trackId: string): void {
      this.queueTrackIds = this.queueTrackIds.filter((id) => id !== trackId);
      this.originalQueueIds = this.originalQueueIds.filter((id) => id !== trackId);
    },

    clearQueue(): void {
      this.queueTrackIds = [];
      this.originalQueueIds = [];
    },

    // Custom Playlists CRUD
    async createPlaylist(name: string): Promise<Playlist | null> {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const pl: Playlist = {
        id: `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        trackIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      this.playlists.push(pl);
      await savePlaylistsToCache(this.playlists);
      return pl;
    },

    async deletePlaylist(playlistId: string): Promise<void> {
      this.playlists = this.playlists.filter((p) => p.id !== playlistId);
      if (this.selectedPlaylistId === playlistId) {
        this.selectedPlaylistId = null;
      }
      await savePlaylistsToCache(this.playlists);
    },

    async renamePlaylist(playlistId: string, newName: string): Promise<void> {
      const pl = this.playlists.find((p) => p.id === playlistId);
      if (!pl || !newName.trim()) return;
      pl.name = newName.trim();
      pl.updatedAt = Date.now();
      await savePlaylistsToCache(this.playlists);
    },

    async addTrackToPlaylist(playlistId: string, trackId: string): Promise<void> {
      const pl = this.playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      if (!pl.trackIds.includes(trackId)) {
        pl.trackIds.push(trackId);
        pl.updatedAt = Date.now();
        await savePlaylistsToCache(this.playlists);
      }
    },

    async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
      const pl = this.playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      pl.trackIds = pl.trackIds.filter((id) => id !== trackId);
      pl.updatedAt = Date.now();
      await savePlaylistsToCache(this.playlists);
    },

    // Custom lyrics / cover & translation
    async setCustomLyricsForTrack(trackId: string, rawOrBytes: ArrayBuffer | string): Promise<void> {
      await saveCustomLyrics(trackId, rawOrBytes);
      if (this.currentTrackId === trackId && this.currentTrack) {
        await this.refreshTrackAssets(this.currentTrack);
      }
    },

    async setCustomCoverForTrack(trackId: string, blob: Blob): Promise<void> {
      await saveCustomCover(trackId, blob);
      if (this.currentTrackId === trackId && this.currentTrack) {
        await this.refreshTrackAssets(this.currentTrack);
      }
    },

    async translateCurrentLyrics(): Promise<void> {
      if (!this.currentTrack || this.currentLyrics.lines.length === 0) return;
      if (this.currentLyrics.hasTranslation) {
        this.showLyricTranslation = !this.showLyricTranslation;
        this.syncSystemLyric(true);
        return;
      }
      const settings = useSettingsStore();
      this.isTranslatingLyrics = true;
      try {
        const translated = await translateAndCacheLyrics(
          this.currentTrack,
          this.currentLyrics.lines,
          'zh-CN',
          settings.neteaseApiBase
        );
        this.currentLyrics = {
          ...this.currentLyrics,
          lines: translated,
          hasTranslation: translated.some((l) => Boolean(l.translation))
        };
        this.showLyricTranslation = true;
        this.syncSystemLyric(true);
      } finally {
        this.isTranslatingLyrics = false;
      }
    }
  }
});
