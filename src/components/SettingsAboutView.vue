<template>
  <section class="settings-view">
    <h2 class="view-title">{{ t.settings.title }}</h2>

    <!-- Appearance & Language -->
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
            ☀️ {{ t.topBar.lightMode }}
          </button>
          <button
            class="glass-btn"
            :class="{ 'glass-btn--primary': settings.theme === 'dark' }"
            @click="settings.setTheme('dark')"
          >
            🌙 {{ t.topBar.darkMode }}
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
    </div>

    <!-- Desktop / Notification Bar Lyrics Settings -->
    <div class="glass-panel section-card">
      <h3>{{ t.desktopLyric.title }}</h3>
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
        <input
          type="color"
          :value="settings.desktopLyric.backgroundColor"
          @input="settings.updateDesktopLyric({ backgroundColor: ($event.target as HTMLInputElement).value })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.opacity }} ({{ Math.round(settings.desktopLyric.backgroundOpacity * 100) }}%)</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          :value="settings.desktopLyric.backgroundOpacity"
          @input="settings.updateDesktopLyric({ backgroundOpacity: Number(($event.target as HTMLInputElement).value) })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.textColor }}</span>
        <input
          type="color"
          :value="settings.desktopLyric.textColor"
          @input="settings.updateDesktopLyric({ textColor: ($event.target as HTMLInputElement).value })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.highlightColor }}</span>
        <input
          type="color"
          :value="settings.desktopLyric.highlightColor"
          @input="settings.updateDesktopLyric({ highlightColor: ($event.target as HTMLInputElement).value })"
        />
      </div>
      <div class="setting-row">
        <span>{{ t.desktopLyric.fontSize }} ({{ settings.desktopLyric.fontSize }}px)</span>
        <input
          type="range"
          min="14"
          max="36"
          step="1"
          :value="settings.desktopLyric.fontSize"
          @input="settings.updateDesktopLyric({ fontSize: Number(($event.target as HTMLInputElement).value) })"
        />
      </div>
      <div class="setting-row">
        <span></span>
        <button class="glass-btn" @click="settings.resetDesktopLyricPosition()">
          {{ t.desktopLyric.resetPos }}
        </button>
      </div>
    </div>

    <!-- iOS Opus & FFmpeg Engine -->
    <div class="glass-panel section-card">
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
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { usePlayerStore } from '@/stores/playerStore';
import { clearOnlineCaches } from '@/services/storage';
import { downloadAndCacheFfmpeg } from '@/services/ffmpegOpusService';

const { t } = useI18n();
const settings = useSettingsStore();
const player = usePlayerStore();

const downloadingFfmpeg = ref(false);
const progress = ref(0);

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

.btn-group {
  display: flex;
  gap: 8px;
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
