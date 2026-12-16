import { defineStore } from 'pinia';
import type { EqPresetId, EqSettings } from '@/types/music';
import { createDefaultEqSettings, EQ_PRESETS } from '@/services/equalizerEngine';
import { audioEngine } from '@/services/audioEngine';
import { loadEqSettingsFromCache, saveEqSettingsToCache } from '@/services/storage';

export const useEqStore = defineStore('eq', {
  state: (): EqSettings => createDefaultEqSettings(),
  actions: {
    async init(): Promise<void> {
      const saved = await loadEqSettingsFromCache();
      if (saved) {
        this.enabled = saved.enabled;
        this.preset = saved.preset;
        this.bands = saved.bands?.length === 24 ? saved.bands.slice() : EQ_PRESETS.flat.slice();
        this.preamp = saved.preamp ?? 0;
        this.bass = saved.bass ?? 0;
        this.mid = saved.mid ?? 0;
        this.treble = saved.treble ?? 0;
        this.surround = saved.surround ?? 0;
        this.balance = saved.balance ?? 0;
      }
      this.syncEngine();
    },
    syncEngine(): void {
      audioEngine.getEqualizer().applySettings({
        enabled: this.enabled,
        preset: this.preset,
        bands: this.bands.slice(),
        preamp: this.preamp,
        bass: this.bass,
        mid: this.mid,
        treble: this.treble,
        surround: this.surround,
        balance: this.balance
      });
      void saveEqSettingsToCache({
        enabled: this.enabled,
        preset: this.preset,
        bands: this.bands.slice(),
        preamp: this.preamp,
        bass: this.bass,
        mid: this.mid,
        treble: this.treble,
        surround: this.surround,
        balance: this.balance
      });
    },
    toggleEnabled(): void {
      this.enabled = !this.enabled;
      this.syncEngine();
    },
    applyPreset(presetId: EqPresetId): void {
      this.preset = presetId;
      this.bands = EQ_PRESETS[presetId].slice();
      this.syncEngine();
    },
    setBandGain(index: number, gain: number): void {
      if (index < 0 || index >= 24) return;
      this.bands[index] = Math.max(-12, Math.min(12, gain));
      this.syncEngine();
    },
    setToneControl(
      key: 'preamp' | 'bass' | 'mid' | 'treble' | 'surround' | 'balance',
      value: number
    ): void {
      this[key] = value;
      this.syncEngine();
    },
    resetAll(): void {
      const def = createDefaultEqSettings();
      this.enabled = def.enabled;
      this.preset = def.preset;
      this.bands = def.bands;
      this.preamp = def.preamp;
      this.bass = def.bass;
      this.mid = def.mid;
      this.treble = def.treble;
      this.surround = def.surround;
      this.balance = def.balance;
      this.syncEngine();
    }
  }
});
