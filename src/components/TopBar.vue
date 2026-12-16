<template>
  <header class="top-bar glass-panel">
    <div class="brand">
      <img src="/favicon.svg" alt="Sugar Player" class="brand-logo" />
      <div class="brand-text">
        <span class="brand-name">{{ t.appName }}</span>
        <span class="brand-sub">{{ t.appSubtitle }}</span>
      </div>
    </div>

    <div class="search-wrap">
      <svg class="search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        v-model="player.searchQuery"
        type="search"
        class="glass-input search-input"
        :placeholder="t.topBar.searchPlaceholder"
      />
    </div>

    <div class="top-actions">
      <button class="glass-btn glass-btn--primary" @click="triggerFolderPick">
        <span>📁</span>
        <span class="hide-sm">{{ t.topBar.importFolder }}</span>
      </button>
      <button class="glass-btn" :title="t.topBar.importFiles" @click="triggerFilesPick">
        <span>🎵</span>
        <span class="hide-md">{{ t.topBar.importFiles }}</span>
      </button>
      <button
        class="glass-btn"
        :title="settings.theme === 'dark' ? t.topBar.lightMode : t.topBar.darkMode"
        @click="settings.toggleTheme()"
      >
        <span>{{ settings.theme === 'dark' ? '☀️' : '🌙' }}</span>
      </button>
      <button class="glass-btn" @click="settings.toggleLanguage()">
        {{ t.topBar.switchLang }}
      </button>
    </div>

    <!-- Fallback inputs for browsers without showDirectoryPicker (e.g. Safari/iOS/Firefox) -->
    <input
      ref="folderInputRef"
      type="file"
      webkitdirectory
      directory
      multiple
      hidden
      @change="onFolderFilesSelected"
    />
    <input
      ref="filesInputRef"
      type="file"
      multiple
      accept=".flac,.wav,.m4a,.mp3,.opus,.ogg,.lrc,.jpg,.jpeg,.png,.webp"
      hidden
      @change="onFolderFilesSelected"
    />
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  scanFromFileList,
  scanNativeMobileLibrary,
  scanWithDirectoryPicker,
  supportsDirectoryPicker
} from '@/services/folderScanner';
import { detectRuntimePlatform, requestPlatformPermissions } from '@/services/permissions';
import { isFfmpegCoreCached, shouldPromptIosOpusFfmpeg } from '@/services/ffmpegOpusService';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const folderInputRef = ref<HTMLInputElement | null>(null);
const filesInputRef = ref<HTMLInputElement | null>(null);

async function handleScanResult(result: { tracks: typeof player.tracks; hasOpus: boolean } | null) {
  if (!result || result.tracks.length === 0) return;
  await player.mergeImportedTracks(result.tracks);
  player.activeTab = 'library';

  if (result.hasOpus && shouldPromptIosOpusFfmpeg(settings.simulateIosOpusCheck)) {
    const cached = await isFfmpegCoreCached();
    if (!cached) {
      const firstOpus = result.tracks.find((tr) => tr.format === 'opus') || null;
      player.pendingOpusTrack = firstOpus;
    }
  }
}

async function triggerFolderPick() {
  const platform = detectRuntimePlatform();
  if (platform === 'android' || platform === 'ios') {
    const ok = await requestPlatformPermissions();
    if (ok && platform === 'android') {
      const nativeRes = await scanNativeMobileLibrary();
      if (nativeRes.tracks.length > 0) {
        await handleScanResult(nativeRes);
        return;
      }
    }
    // Also allow picker on mobile if user picks specific folder/files
    folderInputRef.value?.click();
    return;
  }

  if (supportsDirectoryPicker()) {
    try {
      const res = await scanWithDirectoryPicker();
      await handleScanResult(res);
      return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  }
  folderInputRef.value?.click();
}

function triggerFilesPick() {
  filesInputRef.value?.click();
}

async function onFolderFilesSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  const res = await scanFromFileList(input.files);
  await handleScanResult(res);
  input.value = '';
}
</script>

<style scoped>
.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.brand-logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
}

.brand-text {
  display: flex;
  flex-direction: column;
}

.brand-name {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: -0.01em;
}

.brand-sub {
  font-size: 11px;
  color: var(--text-muted);
}

.search-wrap {
  position: relative;
  flex: 1;
  max-width: 460px;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  padding-left: 36px;
  border-radius: 999px;
}

.top-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

@media (max-width: 960px) {
  .brand-sub,
  .hide-md {
    display: none;
  }
}

@media (max-width: 640px) {
  .hide-sm {
    display: none;
  }
  .top-bar {
    padding: 8px 10px;
    gap: 8px;
  }
}
</style>
