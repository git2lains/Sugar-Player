<template>
  <section class="eq-view">
    <div class="view-header">
      <div>
        <h2 class="view-title">{{ t.equalizer.title }}</h2>
        <span class="view-sub">
          {{ eq.enabled ? t.equalizer.enabledDesc : t.equalizer.disabledDesc }}
        </span>
      </div>

      <div class="eq-header-controls">
        <label class="switch-label glass-panel">
          <input type="checkbox" :checked="eq.enabled" @change="eq.toggleEnabled()" />
          <span>{{ t.equalizer.masterSwitch }}</span>
        </label>
        <button class="glass-btn" @click="eq.resetAll()">
          {{ t.equalizer.resetAll }}
        </button>
      </div>
    </div>

    <!-- Presets -->
    <div class="glass-panel section-card">
      <div class="section-title">{{ t.equalizer.presetsTitle }}</div>
      <div class="preset-grid">
        <button
          v-for="pid in presetOrder"
          :key="pid"
          class="preset-chip"
          :class="{ 'preset-chip--active': eq.preset === pid }"
          @click="eq.applyPreset(pid)"
        >
          {{ t.equalizer.presets[pid] }}
        </button>
      </div>
    </div>

    <!-- 24-Band Sliders -->
    <div class="glass-panel section-card" :class="{ 'eq-disabled': !eq.enabled }">
      <div class="bands-scroll">
        <div v-for="(freqLabel, idx) in EQ_BAND_LABELS" :key="freqLabel" class="band-col">
          <span class="band-db">{{ eq.bands[idx] > 0 ? `+${eq.bands[idx]}` : eq.bands[idx] }}</span>
          <input
            type="range"
            class="vertical-slider"
            min="-12"
            max="12"
            step="0.5"
            :value="eq.bands[idx]"
            :disabled="!eq.enabled"
            @input="onBandChange(idx, $event)"
          />
          <span class="band-freq">{{ freqLabel }}</span>
        </div>
      </div>
    </div>

    <!-- Preamp / Bass / Mid / Treble / Surround / Balance -->
    <div class="glass-panel section-card" :class="{ 'eq-disabled': !eq.enabled }">
      <div class="section-title">{{ t.equalizer.controlsTitle }}</div>
      <div class="tone-grid">
        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.preamp }}</span>
            <span>{{ eq.preamp > 0 ? `+${eq.preamp}` : eq.preamp }} dB</span>
          </div>
          <input
            type="range"
            min="-12"
            max="12"
            step="0.5"
            :value="eq.preamp"
            :disabled="!eq.enabled"
            @input="onTone('preamp', $event)"
          />
        </div>

        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.bass }}</span>
            <span>{{ eq.bass > 0 ? `+${eq.bass}` : eq.bass }} dB</span>
          </div>
          <input
            type="range"
            min="-12"
            max="12"
            step="0.5"
            :value="eq.bass"
            :disabled="!eq.enabled"
            @input="onTone('bass', $event)"
          />
        </div>

        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.mid }}</span>
            <span>{{ eq.mid > 0 ? `+${eq.mid}` : eq.mid }} dB</span>
          </div>
          <input
            type="range"
            min="-12"
            max="12"
            step="0.5"
            :value="eq.mid"
            :disabled="!eq.enabled"
            @input="onTone('mid', $event)"
          />
        </div>

        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.treble }}</span>
            <span>{{ eq.treble > 0 ? `+${eq.treble}` : eq.treble }} dB</span>
          </div>
          <input
            type="range"
            min="-12"
            max="12"
            step="0.5"
            :value="eq.treble"
            :disabled="!eq.enabled"
            @input="onTone('treble', $event)"
          />
        </div>

        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.surround }}</span>
            <span>{{ eq.surround }}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            :value="eq.surround"
            :disabled="!eq.enabled"
            @input="onTone('surround', $event)"
          />
        </div>

        <div class="tone-item">
          <div class="tone-head">
            <span>{{ t.equalizer.balance }}</span>
            <span>{{ formatBalance(eq.balance) }}</span>
          </div>
          <input
            type="range"
            min="-1"
            max="1"
            step="0.05"
            :value="eq.balance"
            :disabled="!eq.enabled"
            @input="onTone('balance', $event)"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from '@/i18n';
import { useEqStore } from '@/stores/eqStore';
import { EQ_BAND_LABELS } from '@/services/equalizerEngine';
import type { EqPresetId } from '@/types/music';

const { t } = useI18n();
const eq = useEqStore();

const presetOrder: EqPresetId[] = [
  'flat',
  'pop',
  'classical',
  'jazz',
  'rock',
  'country',
  'dance',
  'ballad',
  'vocal',
  'blues',
  'electronic'
];

function onBandChange(idx: number, e: Event) {
  const val = Number((e.target as HTMLInputElement).value);
  eq.setBandGain(idx, val);
}

function onTone(
  key: 'preamp' | 'bass' | 'mid' | 'treble' | 'surround' | 'balance',
  e: Event
) {
  const val = Number((e.target as HTMLInputElement).value);
  eq.setToneControl(key, val);
}

function formatBalance(val: number): string {
  if (Math.abs(val) < 0.03) return t.value.equalizer.balanceCenter;
  const pct = Math.round(Math.abs(val) * 100);
  return val < 0
    ? `${t.value.equalizer.balanceLeft} ${pct}%`
    : `${t.value.equalizer.balanceRight} ${pct}%`;
}
</script>

<style scoped>
.eq-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.view-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.view-title {
  margin: 0;
  font-size: 20px;
}

.view-sub {
  font-size: 12.5px;
  color: var(--text-muted);
}

.eq-header-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.switch-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.section-card {
  padding: 16px;
  transition: opacity 0.2s ease;
}

.eq-disabled {
  opacity: 0.52;
}

.section-title {
  font-size: 13.5px;
  font-weight: 600;
  margin-bottom: 12px;
  color: var(--text-secondary);
}

.preset-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.preset-chip {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: transparent;
  color: var(--text-primary);
  font-size: 12.5px;
  cursor: pointer;
  transition: all 0.2s;
}

.preset-chip--active {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
}

.bands-scroll {
  display: grid;
  grid-template-columns: repeat(24, minmax(28px, 1fr));
  gap: 4px;
  overflow-x: auto;
  padding-bottom: 6px;
}

.band-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.band-db {
  font-size: 10px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.vertical-slider {
  writing-mode: vertical-lr;
  direction: rtl;
  height: 140px;
  width: 20px;
  accent-color: var(--accent);
  cursor: pointer;
}

.band-freq {
  font-size: 10.5px;
  color: var(--text-secondary);
}

.tone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.tone-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tone-head {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.tone-item input[type='range'] {
  width: 100%;
  accent-color: var(--accent);
}
</style>
