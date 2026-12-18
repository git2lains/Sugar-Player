import { describe, expect, it, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';

describe('Back navigation & scan folder management', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('opens Now Playing on Cover page (1) and navigates Back inward to library', () => {
    const player = usePlayerStore();
    player.activeTab = 'artists';
    player.selectedArtist = 'A-Lin';
    player.openNowPlaying();

    expect(player.showNowPlaying).toBe(true);
    expect(player.nowPlayingPage).toBe(1);

    // Swipe to lyrics page (2), open asset sheet & queue drawer
    player.nowPlayingPage = 2;
    player.showAssetSheet = true;
    player.showQueueDrawer = true;

    // 1st Back: closes PlayQueueDrawer
    expect(player.handleBackNavigation()).toBe(true);
    expect(player.showQueueDrawer).toBe(false);
    expect(player.showAssetSheet).toBe(true);

    // 2nd Back: closes NowPlaying asset sheet menu
    expect(player.handleBackNavigation()).toBe(true);
    expect(player.showAssetSheet).toBe(false);
    expect(player.showNowPlaying).toBe(true);

    // 3rd Back: exits NowPlaying (even from Lyrics page 2) directly back to music list ('library')
    expect(player.handleBackNavigation()).toBe(true);
    expect(player.showNowPlaying).toBe(false);
    expect(player.nowPlayingPage).toBe(1);
    expect(player.activeTab).toBe('library');

    // Clear selectedArtist if set while back
    expect(player.handleBackNavigation()).toBe(true);
    expect(player.selectedArtist).toBeNull();

    // At root library with no overlays -> returns false (can minimize app)
    expect(player.handleBackNavigation()).toBe(false);
  });

  it('navigates back to library from non-library tabs such as settings or equalizer', () => {
    const player = usePlayerStore();
    player.activeTab = 'settings';

    expect(player.handleBackNavigation()).toBe(true);
    expect(player.activeTab).toBe('library');
    expect(player.handleBackNavigation()).toBe(false);
  });

  it('adds, toggles, deduplicates, and removes configured scan folders', () => {
    const settings = useSettingsStore();

    settings.addScanFolder({ name: 'Music', path: 'Music/' });
    settings.addScanFolder({ name: 'Music', path: 'Music/' }); // duplicate path ignored
    settings.addScanFolder({ name: 'OPUS', path: 'Download/OPUS/' });

    expect(settings.scanFolders).toHaveLength(2);
    expect(settings.scanFolders[0].enabled).toBe(true);

    const firstId = settings.scanFolders[0].id;
    settings.toggleScanFolder(firstId);
    expect(settings.scanFolders[0].enabled).toBe(false);

    settings.removeScanFolder(firstId);
    expect(settings.scanFolders).toHaveLength(1);
    expect(settings.scanFolders[0].name).toBe('OPUS');
  });

  it('toggles translated lyrics visibility off and back on without losing translations', async () => {
    const player = usePlayerStore();
    player.currentTrackId = 't1';
    player.tracks = [
      {
        id: 't1',
        fileName: 'Song.opus',
        relativePath: 'Song.opus',
        title: 'Song',
        artist: 'Artist',
        artists: ['Artist'],
        album: 'Album',
        duration: 180,
        format: 'opus',
        size: 1024,
        lastModified: 1,
        folderName: 'Music'
      }
    ];
    player.currentLyrics = {
      source: 'online',
      rawLrc: '[00:01.00]Hello',
      lines: [{ time: 1, text: 'Hello', translation: '你好' }],
      hasTranslation: true
    };
    player.showLyricTranslation = true;

    await player.translateCurrentLyrics();
    expect(player.showLyricTranslation).toBe(false);
    expect(player.currentLyrics.lines[0].translation).toBe('你好');

    await player.translateCurrentLyrics();
    expect(player.showLyricTranslation).toBe(true);
  });

  it('persists desktop close behavior choices (ask, minimize, exit)', async () => {
    const settings = useSettingsStore();
    expect(settings.closeAction).toBe('ask');

    settings.setCloseAction('minimize');
    await settings.persist();
    expect(settings.closeAction).toBe('minimize');

    setActivePinia(createPinia());
    const reloaded = useSettingsStore();
    await reloaded.init();
    expect(reloaded.closeAction).toBe('minimize');

    reloaded.setCloseAction('exit');
    await reloaded.persist();
    setActivePinia(createPinia());
    const reloadedExit = useSettingsStore();
    await reloadedExit.init();
    expect(reloadedExit.closeAction).toBe('exit');
  });
});
