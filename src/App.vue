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

      <main class="main-content glass-panel">
        <PermissionBanner />

        <LibraryView v-if="player.activeTab === 'library'" />
        <ArtistsView v-else-if="player.activeTab === 'artists'" />
        <PlaylistsView v-else-if="player.activeTab === 'playlists'" />
        <EqualizerView v-else-if="player.activeTab === 'equalizer'" />
        <SettingsAboutView v-else-if="player.activeTab === 'settings'" />
      </main>
    </div>

    <PlayerBar />
  </div>

  <NowPlayingDrawer />
  <PlayQueueDrawer />
  <DesktopLyricsOverlay />
  <OpusFfmpegModal />

  <transition name="toast">
    <div v-if="player.toastMessage" class="sugar-toast glass-panel-elevated">
      {{ player.toastMessage }}
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useEqStore } from '@/stores/eqStore';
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

onMounted(async () => {
  await settings.init();
  await eq.init();
  await player.init();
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
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px);
}
</style>
