<template>
  <header class="top-bar glass-panel">
    <div class="brand">
      <img :src="logoUrl" alt="Sugar Player" class="brand-logo" />
      <div class="brand-text">
        <span class="brand-name">{{ t.appName }}</span>
        <span class="brand-sub">{{ t.appSubtitle }}</span>
      </div>
    </div>

    <div class="search-wrap">
      <SugarIcon name="search" :size="16" class="search-icon" />
      <input
        v-model="player.searchQuery"
        type="search"
        class="glass-input search-input"
        :placeholder="t.topBar.searchPlaceholder"
      />
    </div>
  </header>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';
import { usePlayerStore } from '@/stores/playerStore';
import SugarIcon from '@/components/SugarIcon.vue';

const { t } = useI18n();
const player = usePlayerStore();
const logoUrl = `${import.meta.env.BASE_URL}logo.png`;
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
  width: 32px;
  height: 32px;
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
  max-width: 520px;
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

@media (max-width: 960px) {
  .brand-sub {
    display: none;
  }
}

@media (max-width: 640px) {
  .brand-text {
    display: none;
  }
  .top-bar {
    padding: 8px 12px;
    gap: 10px;
  }
}
</style>
