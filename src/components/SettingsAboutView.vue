<template>
  <section class="settings-view">
    <h2 class="view-title">{{ t.settings.title }}</h2>

    <!-- Appearance, Glassmorphism & Backdrop -->
    <div class="glass-panel section-card">
      <h3>{{ t.settings.appearanceTitle }}</h3>
      <div class="setting-row">
        <span>{{ t.settings.themeLabel }}</span>
        <div class="btn-group">
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.theme === 'light' }"
            @click="settings.setTheme('light')"
          >
            <SugarIcon name="sun" :size="15" />
            <span>{{ t.topBar.lightMode }}</span>
          </button>
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.theme === 'dark' }"
            @click="settings.setTheme('dark')"
          >
            <SugarIcon name="moon" :size="15" />
            <span>{{ t.topBar.darkMode }}</span>
          </button>
        </div>
      </div>

      <div class="setting-row">
        <span>{{ t.settings.languageLabel }}</span>
        <div class="btn-group">
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.language === 'zh-CN' }"
            @click="settings.setLanguage('zh-CN')"
          >
            简体中文
          </button>
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.language === 'en-US' }"
            @click="settings.setLanguage('en-US')"
          >
            English
          </button>
        </div>
      </div>

      <div class="setting-row">
        <span>{{ t.settings.uiBgColorLabel }}</span>
        <div class="color-picker-wrap">
          <span class="color-hex">{{ settings.uiAppearance.backgroundColor }}</span>
          <input
            type="color"
            :value="settings.uiAppearance.backgroundColor"
            @input="onUiBgColor($event)"
            @change="onUiBgColor($event)"
          />
        </div>
      </div>

      <div class="setting-row">
        <span>{{ t.settings.uiGlassOpacityLabel }}</span>
        <div class="range-wrap">
          <span class="color-hex">{{ Math.round(settings.uiAppearance.glassOpacity * 100) }}%</span>
          <input
            type="range"
            min="0"
            max="0.92"
            step="0.02"
            :value="settings.uiAppearance.glassOpacity"
            @input="onUiOpacity($event)"
            @change="onUiOpacity($event)"
          />
        </div>
      </div>

      <div class="setting-row">
        <span>{{ t.settings.uiGlassBlurLabel }}</span>
        <div class="range-wrap">
          <span class="color-hex">{{ settings.uiAppearance.glassBlur }}px</span>
          <input
            type="range"
            min="0"
            max="42"
            step="1"
            :value="settings.uiAppearance.glassBlur"
            @input="onUiBlur($event)"
            @change="onUiBlur($event)"
          />
        </div>
      </div>

      <div class="setting-row">
        <span>{{ t.settings.albumBackdropLabel }}</span>
        <input
          type="checkbox"
          :checked="settings.uiAppearance.albumArtBackdrop"
          @change="settings.updateUiAppearance({ albumArtBackdrop: ($event.target as HTMLInputElement).checked })"
        />
      </div>

      <div class="setting-row">
        <span></span>
        <button class="glass-btn" @click="settings.resetUiAppearance()">
          {{ t.settings.resetAppearanceBtn }}
        </button>
      </div>
    </div>

    <!-- Scan Folders & Storage Permission -->
    <div class="glass-panel section-card">
      <h3>{{ t.settings.scanFoldersTitle }}</h3>
      <div class="setting-row">
        <span>{{ t.settings.storagePermLabel }}</span>
        <div class="btn-group">
          <span class="glass-badge">
            {{ storageGranted ? t.desktopLyric.overlayPermGranted : t.desktopLyric.overlayPermMissing }}
          </span>
          <button v-if="!storageGranted" class="glass-btn glass-btn--primary" @click="authorizeStorage">
            {{ t.desktopLyric.overlayPermBtn }}
          </button>
        </div>
      </div>

      <div v-if="settings.scanFolders.length === 0" class="muted-desc">
        {{ t.settings.scanAllFallback }}
      </div>
      <div v-else class="scan-folder-list">
        <div v-for="folder in settings.scanFolders" :key="folder.id" class="scan-folder-item">
          <label class="folder-toggle">
            <input
              type="checkbox"
              :checked="folder.enabled"
              @change="settings.toggleScanFolder(folder.id)"
            />
            <span class="folder-meta">
              <strong class="folder-name">{{ folder.name }}</strong>
              <span v-if="folder.path && folder.path !== folder.name" class="folder-path">{{ folder.path }}</span>
            </span>
          </label>
          <button
            class="folder-del-btn"
            :title="t.playlists.deletePlaylist"
            @click="settings.removeScanFolder(folder.id)"
          >
            <SugarIcon name="close" :size="14" />
          </button>
        </div>
      </div>

      <div class="btn-group btn-group--wrap">
        <button class="glass-btn" @click="addConfiguredFolder">
          <SugarIcon name="folder" :size="14" />
          <span>{{ t.settings.addFolderBtn }}</span>
        </button>
        <button class="glass-btn" @click="triggerFilesPick">
          <SugarIcon name="file-plus" :size="14" />
          <span>{{ t.topBar.importFiles }}</span>
        </button>
        <button class="glass-btn glass-btn--primary" :disabled="scanningFolders" @click="scanConfiguredFolders">
          <SugarIcon name="search" :size="14" />
          <span>{{ t.settings.scanNowBtn }}</span>
        </button>
      </div>
      <input
        ref="settingsFolderInputRef"
        type="file"
        webkitdirectory
        directory
        multiple
        hidden
        @change="onSettingsWebFolderPicked"
      />
      <input
        ref="settingsFilesInputRef"
        type="file"
        multiple
        accept=".flac,.wav,.m4a,.mp3,.opus,.ogg,.lrc,.jpg,.jpeg,.png,.webp"
        hidden
        @change="onSettingsWebFilesPicked"
      />
    </div>

    <!-- Desktop / Notification Bar Lyrics Settings -->
    <div class="glass-panel section-card">
      <h3>{{ t.desktopLyric.title }}</h3>
      <div v-if="isAndroidPlatform" class="setting-row">
        <div>
          <div>{{ t.desktopLyric.overlayPermLabel }}</div>
          <div class="muted-desc">
            {{ overlayGranted ? t.desktopLyric.overlayPermGranted : t.desktopLyric.overlayPermMissing }}
          </div>
        </div>
        <button v-if="!overlayGranted" class="glass-btn glass-btn--primary" @click="requestAndroidOverlay">
          {{ t.desktopLyric.overlayPermBtn }}
        </button>
        <span v-else class="glass-badge">{{ t.desktopLyric.overlayPermGranted }}</span>
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.enable }}</span>
        <input
          type="checkbox"
          :checked="settings.desktopLyric.enabled"
          @change="settings.updateDesktopLyric({ enabled: ($event.target as HTMLInputElement).checked })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.lock }}</span>
        <input
          type="checkbox"
          :checked="settings.desktopLyric.locked"
          @change="settings.updateDesktopLyric({ locked: ($event.target as HTMLInputElement).checked })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.solidBg }}</span>
        <input
          type="checkbox"
          :checked="settings.desktopLyric.solidBackground"
          @change="settings.updateDesktopLyric({ solidBackground: ($event.target as HTMLInputElement).checked })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.bgColor }}</span>
        <div class="color-picker-wrap">
          <span class="color-hex">{{ settings.desktopLyric.backgroundColor }}</span>
          <input
            type="color"
            :value="settings.desktopLyric.backgroundColor"
            @input="onLyricPatch('backgroundColor', ($event.target as HTMLInputElement).value)"
            @change="onLyricPatch('backgroundColor', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.opacity }}</span>
        <div class="range-wrap">
          <span class="color-hex">{{ Math.round(settings.desktopLyric.backgroundOpacity * 100) }}%</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            :value="settings.desktopLyric.backgroundOpacity"
            @input="onLyricPatch('backgroundOpacity', Number(($event.target as HTMLInputElement).value))"
            @change="onLyricPatch('backgroundOpacity', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.textColor }}</span>
        <input
          type="color"
          :value="settings.desktopLyric.textColor"
          @input="onLyricPatch('textColor', ($event.target as HTMLInputElement).value)"
          @change="onLyricPatch('textColor', ($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.highlightColor }}</span>
        <input
          type="color"
          :value="settings.desktopLyric.highlightColor"
          @input="onLyricPatch('highlightColor', ($event.target as HTMLInputElement).value)"
          @change="onLyricPatch('highlightColor', ($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.fontSize }}</span>
        <div class="range-wrap">
          <span class="color-hex">{{ settings.desktopLyric.fontSize }}px</span>
          <input
            type="range"
            min="14"
            max="36"
            step="1"
            :value="settings.desktopLyric.fontSize"
            @input="onLyricPatch('fontSize', Number(($event.target as HTMLInputElement).value))"
            @change="onLyricPatch('fontSize', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </div>

      <!-- Inline Live Preview for Desktop/Floating Lyrics -->
      <div class="lyric-preview-stage">
        <span class="preview-caption">{{ t.settings.previewLabel }}</span>
        <div class="lyric-preview-box" :style="lyricPreviewStyle">
          <div :style="{ color: settings.desktopLyric.highlightColor, fontSize: `${settings.desktopLyric.fontSize}px`, fontWeight: 700 }">
            {{ player.activeLyricLine?.text || player.currentTrack?.title || 'Sugar Player · Salt Glass' }}
          </div>
          <div :style="{ color: settings.desktopLyric.textColor, fontSize: `${Math.round(settings.desktopLyric.fontSize * 0.72)}px`, marginTop: '4px' }">
            {{ player.activeLyricLine?.translation || '实时透明度与背景色预览' }}
          </div>
        </div>
      </div>

      <div class="setting-row">
        <span></span>
        <button class="glass-btn" @click="settings.resetDesktopLyricPosition()">
          {{ t.desktopLyric.resetPos }}
        </button>
      </div>
    </div>

    <!-- Desktop Window Close & Tray Behavior (only shown on Tauri Desktop) -->
    <div v-if="isDesktopPlatform" class="glass-panel section-card">
      <h3>{{ t.settings.desktopTitle }}</h3>
      <div class="setting-row">
        <span>{{ t.settings.closeActionLabel }}</span>
        <div class="btn-group btn-group--wrap">
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.closeAction === 'ask' }"
            @click="settings.setCloseAction('ask')"
          >
            {{ t.settings.closeActionAsk }}
          </button>
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.closeAction === 'minimize' }"
            @click="settings.setCloseAction('minimize')"
          >
            {{ t.settings.closeActionMinimize }}
          </button>
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.closeAction === 'exit' }"
            @click="settings.setCloseAction('exit')"
          >
            {{ t.settings.closeActionExit }}
          </button>
        </div>
      </div>
    </div>

    <!-- iOS Opus & FFmpeg Engine (only shown on iOS) -->
    <div v-if="isIosPlatform" class="glass-panel section-card">
      <h3>{{ t.settings.compatTitle }}</h3>
      <div class="setting-row">
        <span>{{ t.settings.ffmpegStatus }}</span>
        <span class="glass-badge">
          {{ settings.ffmpegCached ? t.settings.ffmpegInstalled : t.settings.ffmpegNotInstalled }}
        </span>
      </div>
      <div class="setting-row">
        <span>{{ t.settings.simulateIosLabel }}</span>
        <input
          type="checkbox"
          :checked="settings.simulateIosOpusCheck"
          @change="settings.setSimulateIosOpusCheck(($event.target as HTMLInputElement).checked)"
        />
      </div>
      <div class="setting-row">
        <span></span>
        <button class="glass-btn glass-btn--primary" :disabled="downloadingFfmpeg" @click="preloadFfmpeg">
          {{ downloadingFfmpeg ? `${progress}%` : t.settings.downloadFfmpegNow }}
        </button>
      </div>
    </div>

    <!-- NetEase Proxy & Cache -->
    <div class="glass-panel section-card">
      <h3>{{ t.settings.apiTitle }}</h3>
      <p class="muted-desc">{{ t.settings.apiDesc }}</p>
      <input
        class="glass-input"
        :value="settings.neteaseApiBase"
        :placeholder="t.settings.apiPlaceholder"
        @change="settings.setNeteaseApiBase(($event.target as HTMLInputElement).value)"
      />
      <div class="setting-row" style="margin-top: 12px">
        <span class="muted-desc">{{ t.settings.cacheDesc }}</span>
        <button class="glass-btn glass-btn--danger" @click="handleClearCache">
          {{ t.settings.clearOnlineCache }}
        </button>
      </div>
    </div>

    <!-- About & Author Website -->
    <div class="glass-panel section-card about-card">
      <h3>{{ t.settings.aboutTitle }}</h3>
      <p class="muted-desc">{{ t.settings.aboutDesc }}</p>
      <div class="setting-row">
        <span>{{ t.settings.authorSiteLabel }}</span>
        <a
          href="https://git2lains.github.io/personal-site"
          target="_blank"
          rel="noopener noreferrer"
          class="author-link"
        >
          https://git2lains.github.io/personal-site ↗
        </a>
      </div>
      <div class="setting-row">
        <span>{{ t.settings.licenseLabel }}</span>
        <span class="glass-badge">{{ t.settings.licenseValue }}</span>
      </div>
      <div class="setting-row">
        <span>{{ t.settings.versionLabel }}</span>
        <span class="glass-badge">v1.0.0</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Capacitor } from '@capacitor/core';
import { useI18n } from '@/i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { usePlayerStore } from '@/stores/playerStore';
import { clearOnlineCaches } from '@/services/storage';
import { downloadAndCacheFfmpeg } from '@/services/ffmpegOpusService';
import { isTauriDesktop } from '@/services/desktopBridge';
import {
  checkPlatformPermissions,
  getLastDirectoryHandle,
  requestPlatformPermissions
} from '@/services/permissions';
import {
  scanFromFileList,
  scanFromSavedDirectoryHandle,
  scanNativeMobileLibrary,
  scanWithDirectoryPicker,
  supportsDirectoryPicker
} from '@/services/folderScanner';
import SugarNativeAudio from '@/native/sugarNativeAudio';
import SugarIcon from '@/components/SugarIcon.vue';
import type { DesktopLyricConfig } from '@/types/music';

const { t } = useI18n();
const settings = useSettingsStore();
const player = usePlayerStore();

const downloadingFfmpeg = ref(false);
const progress = ref(0);
const isAndroidPlatform = computed(() => Capacitor.getPlatform() === 'android');
const isIosPlatform = computed(() => Capacitor.getPlatform() === 'ios');
const isDesktopPlatform = computed(() => isTauriDesktop());
const overlayGranted = ref(true);
const storageGranted = ref(true);
const scanningFolders = ref(false);
const settingsFolderInputRef = ref<HTMLInputElement | null>(null);
const settingsFilesInputRef = ref<HTMLInputElement | null>(null);

function triggerFilesPick() {
  settingsFilesInputRef.value?.click();
}

async function onSettingsWebFilesPicked(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  const res = await scanFromFileList(input.files);
  if (res.tracks.length > 0) {
    await player.mergeImportedTracks(res.tracks);
  }
  player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
  input.value = '';
}

async function refreshOverlayStatus() {
  if (!isAndroidPlatform.value) return;
  const res = await SugarNativeAudio.checkOverlayPermission().catch(() => ({ granted: false }));
  overlayGranted.value = res.granted;
}

async function refreshStorageStatus() {
  const perm = await checkPlatformPermissions().catch(() => null);
  storageGranted.value = perm ? perm.granted : true;
}

async function authorizeStorage() {
  const ok = await requestPlatformPermissions();
  await refreshStorageStatus();
  if (ok) {
    player.showToast(t.value.permissions.granted);
  }
}

async function addConfiguredFolder() {
  if (isAndroidPlatform.value) {
    if (!storageGranted.value) {
      await authorizeStorage();
    }
    try {
      const picked = await SugarNativeAudio.pickScanFolder();
      if (picked && picked.path) {
        await settings.addScanFolder({
          name: picked.name || picked.path,
          path: picked.path,
          uri: picked.uri
        });
      }
    } catch {
      // User cancelled picker
    }
    return;
  }

  if (supportsDirectoryPicker()) {
    try {
      const res = await scanWithDirectoryPicker();
      if (!res) return;
      if (res.folderName) {
        settings.addScanFolder({ name: res.folderName, path: res.folderName });
      }
      if (res.tracks.length > 0) {
        await player.mergeImportedTracks(res.tracks);
      }
      player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
      return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  }
  settingsFolderInputRef.value?.click();
}

async function onSettingsWebFolderPicked(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  const res = await scanFromFileList(input.files);
  if (res.folderName) {
    await settings.addScanFolder({ name: res.folderName, path: res.folderName });
  }
  if (res.tracks.length > 0) {
    await player.mergeImportedTracks(res.tracks);
  }
  player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
  input.value = '';
}

async function scanConfiguredFolders() {
  scanningFolders.value = true;
  try {
    const enabledPaths = settings.scanFolders.filter((f) => f.enabled).map((f) => f.path);
    if (isAndroidPlatform.value) {
      const ok = storageGranted.value || (await requestPlatformPermissions());
      await refreshStorageStatus();
      if (!ok) return;
      const res = await scanNativeMobileLibrary(enabledPaths);
      await player.replaceLibraryTracks(res.tracks);
      player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
      return;
    }

    const handle = await getLastDirectoryHandle();
    if (handle) {
      const res = await scanFromSavedDirectoryHandle(handle);
      await player.replaceLibraryTracks(res.tracks);
      player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
      return;
    }

    if (supportsDirectoryPicker()) {
      const res = await scanWithDirectoryPicker();
      if (!res) return;
      if (res.folderName) {
        settings.addScanFolder({ name: res.folderName, path: res.folderName });
      }
      await player.replaceLibraryTracks(res.tracks);
      player.showToast(`${t.value.settings.scanDoneToast} (${res.tracks.length})`);
      return;
    }

    settingsFolderInputRef.value?.click();
  } finally {
    scanningFolders.value = false;
  }
}

async function requestAndroidOverlay() {
  await SugarNativeAudio.requestOverlayPermission().catch(() => {});
  setTimeout(() => {
    void refreshOverlayStatus();
  }, 1000);
}

onMounted(() => {
  void refreshOverlayStatus();
  void refreshStorageStatus();
});

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#1a2436').replace('#', '');
  const expanded = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const num = parseInt(expanded, 16);
  if (Number.isNaN(num)) return `rgba(26, 36, 54, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const lyricPreviewStyle = computed(() => {
  const cfg = settings.desktopLyric;
  const alpha = cfg.solidBackground ? cfg.backgroundOpacity : cfg.backgroundOpacity * 0.65;
  const blur = cfg.solidBackground ? 'none' : 'blur(18px)';
  return {
    backgroundColor: hexToRgba(cfg.backgroundColor, alpha),
    backdropFilter: blur,
    WebkitBackdropFilter: blur
  };
});

function onUiBgColor(e: Event) {
  settings.updateUiAppearance({ backgroundColor: (e.target as HTMLInputElement).value });
}

function onUiOpacity(e: Event) {
  settings.updateUiAppearance({ glassOpacity: Number((e.target as HTMLInputElement).value) });
}

function onUiBlur(e: Event) {
  settings.updateUiAppearance({ glassBlur: Number((e.target as HTMLInputElement).value) });
}

function onLyricPatch<K extends keyof DesktopLyricConfig>(key: K, value: DesktopLyricConfig[K]) {
  settings.updateDesktopLyric({ [key]: value } as Partial<DesktopLyricConfig>);
}

async function preloadFfmpeg() {
  downloadingFfmpeg.value = true;
  progress.value = 0;
  try {
    await downloadAndCacheFfmpeg((p) => {
      progress.value = p;
    });
    settings.setFfmpegCached(true);
    player.showToast(t.value.opusModal.readyToast);
  } catch (err) {
    player.showToast((err as Error)?.message || 'FFmpeg download failed');
  } finally {
    downloadingFfmpeg.value = false;
  }
}

async function handleClearCache() {
  await clearOnlineCaches();
  player.showToast(t.value.settings.cacheCleared);
}
</script>

<style scoped>
.settings-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.view-title {
  margin: 0;
  font-size: 20px;
}

.section-card {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-card h3 {
  margin: 0;
  font-size: 15.5px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
}

.setting-row input[type='range'] {
  width: 150px;
  accent-color: var(--accent);
}

.range-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.scan-folder-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.scan-folder-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
}

.folder-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
  cursor: pointer;
}

.folder-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.folder-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.folder-path {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.folder-del-btn {
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  padding: 5px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.folder-del-btn:hover {
  color: var(--danger);
  background: var(--glass-bg-hover);
}

.color-picker-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.color-hex {
  font-size: 12px;
  font-family: monospace;
  color: var(--text-muted);
}

.btn-group {
  display: flex;
  gap: 8px;
}

.btn-group--wrap {
  flex-wrap: wrap;
}

.lyric-preview-stage {
  padding: 14px;
  border-radius: 14px;
  background-image:
    radial-gradient(circle at 20% 30%, rgba(120, 148, 178, 0.35), transparent 55%),
    radial-gradient(circle at 80% 70%, rgba(168, 142, 148, 0.3), transparent 55%);
  border: 1px dashed var(--glass-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.preview-caption {
  font-size: 11px;
  color: var(--text-muted);
}

.lyric-preview-box {
  padding: 10px 20px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  text-align: center;
  min-width: 240px;
  transition: background-color 0.15s ease;
}

.muted-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.author-link {
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
  word-break: break-all;
}

.author-link:hover {
  text-decoration: underline;
}
</style>
