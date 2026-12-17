<template>
  <div v-if="showBanner" class="perm-banner glass-panel-elevated">
    <div class="perm-info">
      <div class="perm-title">
        {{ isMobile ? t.permissions.mobileTitle : t.permissions.webRestoreTitle }}
      </div>
      <div class="perm-desc">
        {{ isMobile ? t.permissions.mobileDesc : t.permissions.webRestoreDesc }}
      </div>
    </div>
    <button class="glass-btn glass-btn--primary" @click="handleGrantOrRestore">
      {{ isMobile ? t.permissions.grantBtn : t.permissions.restoreBtn }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  checkPlatformPermissions,
  getLastDirectoryHandle,
  requestPlatformPermissions,
  type PermissionStateInfo
} from '@/services/permissions';
import { scanFromSavedDirectoryHandle, scanNativeMobileLibrary } from '@/services/folderScanner';

const { t } = useI18n();
const player = usePlayerStore();
const settings = useSettingsStore();
const permInfo = ref<PermissionStateInfo | null>(null);

const isMobile = computed(() => permInfo.value?.platform === 'android' || permInfo.value?.platform === 'ios');

const showBanner = computed(() => {
  if (!permInfo.value) return false;
  if (isMobile.value && !permInfo.value.granted) return true;
  if (permInfo.value.canRestoreWebHandle && !permInfo.value.granted) return true;
  return false;
});

onMounted(async () => {
  permInfo.value = await checkPlatformPermissions();
  // Silently restore Web File handles if directory permission is already granted
  if (permInfo.value.platform === 'web' && permInfo.value.granted && player.tracks.length > 0) {
    const handle = await getLastDirectoryHandle();
    if (handle) {
      const res = await scanFromSavedDirectoryHandle(handle).catch(() => null);
      if (res && res.tracks.length > 0) {
        await player.mergeImportedTracks(res.tracks);
      }
    }
  }
  // Only auto-scan on Android when library cache is empty and permission is granted
  if (permInfo.value.platform === 'android' && permInfo.value.granted && player.tracks.length === 0) {
    const enabledFolders = settings.scanFolders.filter((f) => f.enabled).map((f) => f.path);
    const res = await scanNativeMobileLibrary(enabledFolders).catch(() => null);
    if (res && res.tracks.length > 0) {
      await player.mergeImportedTracks(res.tracks);
    }
  }
});

async function handleGrantOrRestore() {
  const ok = await requestPlatformPermissions();
  if (!ok) return;

  if (permInfo.value?.platform === 'android') {
    if (player.tracks.length === 0) {
      const enabledFolders = settings.scanFolders.filter((f) => f.enabled).map((f) => f.path);
      const res = await scanNativeMobileLibrary(enabledFolders);
      if (res.tracks.length > 0) {
        await player.mergeImportedTracks(res.tracks);
      }
    }
  } else if (permInfo.value?.canRestoreWebHandle) {
    const handle = await getLastDirectoryHandle();
    if (handle) {
      const res = await scanFromSavedDirectoryHandle(handle);
      await player.mergeImportedTracks(res.tracks);
    }
  }

  permInfo.value = await checkPlatformPermissions();
  player.showToast(t.value.permissions.granted);
}
</script>

<style scoped>
.perm-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 18px;
  margin-bottom: 14px;
}

.perm-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 3px;
}

.perm-desc {
  font-size: 12.5px;
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .perm-banner {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
