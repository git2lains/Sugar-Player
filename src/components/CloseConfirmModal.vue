<template>
  <div v-if="visible" class="modal-backdrop" @click.self="visible = false">
    <div class="modal-card glass-panel-elevated">
      <h3>{{ t.closeModal.title }}</h3>
      <p class="modal-desc">{{ t.closeModal.desc }}</p>

      <label class="remember-row">
        <input v-model="rememberChoice" type="checkbox" />
        <span>{{ t.closeModal.rememberLabel }}</span>
      </label>

      <div class="modal-actions">
        <button class="glass-btn" @click="visible = false">
          {{ t.common.cancel }}
        </button>
        <button class="glass-btn glass-btn--primary" @click="chooseMinimize">
          {{ t.closeModal.minimizeBtn }}
        </button>
        <button class="glass-btn glass-btn--danger" @click="chooseExit">
          {{ t.closeModal.exitBtn }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from '@/i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { audioEngine } from '@/services/audioEngine';
import {
  exitDesktopApp,
  hideMainWindowToTray,
  onDesktopCloseRequested
} from '@/services/desktopBridge';

const { t } = useI18n();
const settings = useSettingsStore();

const visible = ref(false);
const rememberChoice = ref(false);
let unlistenClose: (() => void) | null = null;

function chooseMinimize() {
  if (rememberChoice.value) {
    settings.setCloseAction('minimize');
  }
  visible.value = false;
  rememberChoice.value = false;
  hideMainWindowToTray();
}

function chooseExit() {
  if (rememberChoice.value) {
    settings.setCloseAction('exit');
  }
  visible.value = false;
  rememberChoice.value = false;
  audioEngine.pause();
  exitDesktopApp();
}

onMounted(() => {
  unlistenClose = onDesktopCloseRequested(() => {
    rememberChoice.value = false;
    visible.value = true;
  });
});

onUnmounted(() => {
  unlistenClose?.();
  unlistenClose = null;
});
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgba(2, 6, 23, 0.58);
  backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.modal-card {
  width: 100%;
  max-width: 440px;
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.modal-card h3 {
  margin: 0;
}

.modal-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.remember-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}
</style>
