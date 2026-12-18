<template>
  <div class="sugar-backdrop" aria-hidden="true">
    <div
      v-if="settings.uiAppearance.albumArtBackdrop && player.currentCover.url"
      class="sugar-cover-mesh"
      :style="{ backgroundImage: `url(${player.currentCover.url})` }"
    ></div>
    <div class="sugar-orb sugar-orb--1" :style="{ background: orbColors.primary }"></div>
    <div class="sugar-orb sugar-orb--2" :style="{ background: orbColors.secondary }"></div>
    <div class="sugar-orb sugar-orb--3" :style="{ background: orbColors.tertiary }"></div>
    <div class="sugar-backdrop-scrim"></div>
  </div>

  <div class="app-shell">
    <TopBar />

    <div class="app-body">
      <SideNav />

      <main class="main-content glass-surface">
        <PermissionBanner />

        <transition name="view-fade" mode="out-in">
          <LibraryView v-if="player.activeTab === 'library'" key="library" />
          <ArtistsView v-else-if="player.activeTab === 'artists'" key="artists" />
          <PlaylistsView v-else-if="player.activeTab === 'playlists'" key="playlists" />
          <EqualizerView v-else-if="player.activeTab === 'equalizer'" key="equalizer" />
          <SettingsAboutView v-else-if="player.activeTab === 'settings'" key="settings" />
        </transition>
      </main>
    </div>

    <PlayerBar />
  </div>

  <NowPlayingDrawer />
  <PlayQueueDrawer />
  <DesktopLyricsOverlay />
  <OpusFfmpegModal />
  <CloseConfirmModal />

  <transition name="toast">
    <div v-if="player.toastMessage" class="sugar-toast glass-panel-elevated">
      {{ player.toastMessage }}
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import type { PluginListenerHandle } from '@capacitor/core';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useEqStore } from '@/stores/eqStore';
import SugarNativeAudio from '@/native/sugarNativeAudio';
import { extractCoverPalette, type ExtractedPalette } from '@/utils/colorExtractor';
import TopBar from '@/components/TopBar.vue';
import SideNav from '@/components/SideNav.vue';
import PermissionBanner from '@/components/PermissionBanner.vue';
import LibraryView from '@/components/LibraryView.vue';
import ArtistsView from '@/components/ArtistsView.vue';
import PlaylistsView from '@/components/PlaylistsView.vue';
import EqualizerView from '@/components/EqualizerView.vue';
import SettingsAboutView from '@/components/SettingsAboutView.vue';
import PlayerBar from '@/components/PlayerBar.vue';
import NowPlayingDrawer from '@/components/NowPlayingDrawer.vue';
import PlayQueueDrawer from '@/components/PlayQueueDrawer.vue';
import DesktopLyricsOverlay from '@/components/DesktopLyricsOverlay.vue';
import OpusFfmpegModal from '@/components/OpusFfmpegModal.vue';
import CloseConfirmModal from '@/components/CloseConfirmModal.vue';

const player = usePlayerStore();
const settings = useSettingsStore();
const eq = useEqStore();

const orbColors = ref<ExtractedPalette>({
  primary: 'var(--bg-orb-1)',
  secondary: 'var(--bg-orb-2)',
  tertiary: 'var(--bg-orb-3)'
});

async function refreshBackdropPalette() {
  if (!settings.uiAppearance.albumArtBackdrop || !player.currentCover.url) {
    orbColors.value = {
      primary: 'var(--bg-orb-1)',
      secondary: 'var(--bg-orb-2)',
      tertiary: 'var(--bg-orb-3)'
    };
    return;
  }
  orbColors.value = await extractCoverPalette(player.currentCover.url, settings.theme);
}

watch(
  () => [player.currentCover.url, settings.theme, settings.uiAppearance.albumArtBackdrop],
  () => {
    void refreshBackdropPalette();
  }
);

let backListener: PluginListenerHandle | null = null;
let hasHistoryGuard = false;
let suppressHistoryPush = false;

function isAtAppRoot(): boolean {
  return (
    !player.showQueueDrawer &&
    !player.showAssetSheet &&
    !player.showNowPlaying &&
    !player.pendingOpusTrack &&
    player.activeTab === 'library'
  );
}

function syncSystemBarStyle() {
  const lightIcons = settings.theme === 'light' && !player.showNowPlaying;
  void SugarNativeAudio.setSystemBarStyle({ lightIcons });
}

watch(
  () => [settings.theme, player.showNowPlaying],
  () => {
    syncSystemBarStyle();
  }
);

function onPopState() {
  hasHistoryGuard = false;
  suppressHistoryPush = true;
  player.handleBackNavigation();
  setTimeout(() => {
    suppressHistoryPush = false;
    if (!isAtAppRoot() && !hasHistoryGuard && typeof window !== 'undefined') {
      window.history.pushState({ sugarNav: true }, '');
      hasHistoryGuard = true;
    }
  }, 0);
}

watch(
  () => [
    player.showQueueDrawer,
    player.showAssetSheet,
    player.showNowPlaying,
    Boolean(player.pendingOpusTrack),
    player.activeTab
  ],
  () => {
    if (suppressHistoryPush || typeof window === 'undefined') return;
    if (!isAtAppRoot() && !hasHistoryGuard) {
      window.history.pushState({ sugarNav: true }, '');
      hasHistoryGuard = true;
    }
  }
);

onMounted(async () => {
  await settings.init();
  await eq.init();
  await player.init();

  const insets = await SugarNativeAudio.getSystemInsets().catch(() => null);
  if (insets && typeof document !== 'undefined') {
    if (insets.top > 0) {
      document.documentElement.style.setProperty('--safe-top', `${insets.top}px`);
    }
    if (insets.bottom > 0) {
      document.documentElement.style.setProperty('--safe-bottom', `${insets.bottom}px`);
    }
  }
  syncSystemBarStyle();

  backListener = await SugarNativeAudio.addListener('backPressed', () => {
    if (!player.handleBackNavigation()) {
      void SugarNativeAudio.minimizeApp();
    }
  }).catch(() => null);

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onPopState);
  }
});

onUnmounted(() => {
  void backListener?.remove();
  if (typeof window !== 'undefined') {
    window.removeEventListener('popstate', onPopState);
  }
});
</script>

<style scoped>
.sugar-toast {
  position: fixed;
  top: 74px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
  padding: 10px 18px;
  font-size: 13px;
  font-weight: 500;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1), transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px);
}

.view-fade-enter-active,
.view-fade-leave-active {
  transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1), transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.view-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.view-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
