<template>
  <div v-if="player.pendingOpusTrack" class="modal-backdrop">
    <div class="modal-card glass-panel-elevated">
      <div class="modal-icon-wrap">
        <SugarIcon name="download" :size="28" />
      </div>
      <h3>{{ t.opusModal.title }}</h3>
      <p class="modal-desc">{{ t.opusModal.desc }}</p>
      <div class="track-pill glass-badge">
        {{ player.pendingOpusTrack.fileName }}
      </div>

      <div v-if="downloading" class="progress-wrap">
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: `${progress}%` }"></div>
        </div>
        <span class="progress-label">{{ t.opusModal.downloading }} ({{ progress }}%)</span>
      </div>

      <div class="modal-actions">
        <button class="glass-btn" :disabled="downloading" @click="player.pendingOpusTrack = null">
          {{ t.opusModal.cancelBtn }}
        </button>
        <button class="glass-btn glass-btn--primary" :disabled="downloading" @click="startDownload">
          {{ t.opusModal.downloadBtn }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { downloadAndCacheFfmpeg } from '@/services/ffmpegOpusService';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();

const downloading = ref(false);
const progress = ref(0);

async function startDownload() {
  downloading.value = true;
  progress.value = 0;
  try {
    await downloadAndCacheFfmpeg((p) => {
      progress.value = p;
    });
    settings.setFfmpegCached(true);
    player.showToast(t.value.opusModal.readyToast);
    const targetTrack = player.pendingOpusTrack;
    player.pendingOpusTrack = null;
    if (targetTrack) {
      await player.playTrack(targetTrack);
    }
  } catch (err) {
    player.showToast((err as Error)?.message || 'FFmpeg download error');
  } finally {
    downloading.value = false;
  }
}
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.6);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 90;
  padding: 16px;
}

.modal-card {
  max-width: 460px;
  width: 100%;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: center;
}

.modal-icon-wrap {
  width: 56px;
  height: 56px;
  margin: 0 auto;
  border-radius: 16px;
  background: var(--accent-soft);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-card h3 {
  margin: 0;
}

.modal-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.55;
}

.track-pill {
  align-self: center;
}

.progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.progress-bar {
  height: 8px;
  border-radius: 999px;
  background: var(--badge-bg);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
  transition: width 0.2s ease;
}

.progress-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.modal-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}
</style>
