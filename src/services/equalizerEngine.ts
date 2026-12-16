import type { EqPresetId, EqSettings } from '@/types/music';

/** 24 ISO-aligned center frequencies from 20Hz sub-bass to 16kHz brilliance */
export const EQ_BAND_FREQUENCIES: readonly number[] = [
  20, 25, 32, 40, 50, 63, 80, 100,
  125, 160, 200, 250, 315, 400, 500, 630,
  800, 1000, 1250, 1600, 2500, 4000, 8000, 16000
] as const;

export const EQ_BAND_LABELS: readonly string[] = [
  '20', '25', '32', '40', '50', '63', '80', '100',
  '125', '160', '200', '250', '315', '400', '500', '630',
  '800', '1k', '1.25k', '1.6k', '2.5k', '4k', '8k', '16k'
] as const;

export const EQ_PRESETS: Record<EqPresetId, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  // 流行 Pop: punchy low-mid warmth & bright vocal presence
  pop: [-1, -1, 0, 1, 2, 3, 3, 2, 1, 0, -1, -1, 0, 1, 2, 2, 3, 3, 2, 2, 3, 3, 2, 1],
  // 古典 Classical: deep sub-extension, natural midrange, airy strings
  classical: [3, 3, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 3],
  // 爵士 Jazz: rich upright bass, warm brass, smooth cymbals
  jazz: [2, 2, 2, 3, 2, 2, 1, 0, -1, -1, 0, 1, 2, 2, 3, 2, 1, 1, 2, 2, 3, 3, 2, 2],
  // 摇滚 Rock: aggressive kick/bass and crisp guitar crunch
  rock: [4, 4, 3, 3, 2, 1, 0, -1, -2, -2, -1, 0, 1, 2, 2, 3, 3, 4, 4, 4, 3, 3, 2, 2],
  // 乡村 Country: clear acoustic guitars and balanced warm lows
  country: [1, 1, 2, 2, 2, 1, 0, 0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 2, 2, 2, 1, 1],
  // 舞曲 Dance: heavy sub-bass punch and sparkling hi-hats
  dance: [5, 5, 4, 4, 3, 2, 1, 0, -1, -2, -1, 0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 4, 4, 3],
  // 慢歌 Ballad: lush emotional mids & gentle low-end warmth
  ballad: [2, 2, 2, 1, 1, 1, 0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0],
  // 人声 Vocal: focused 300Hz-4kHz clarity, reduced sub rumble
  vocal: [-3, -3, -2, -2, -1, -1, 0, 0, 1, 2, 2, 3, 3, 4, 4, 4, 4, 3, 3, 2, 2, 1, 0, -1],
  // 蓝调 Blues: soulful midrange and warm vintage low end
  blues: [2, 3, 3, 2, 2, 1, 0, -1, -1, 0, 1, 2, 2, 2, 3, 3, 2, 2, 1, 1, 2, 2, 1, 0],
  // 电子乐 Electronic: deep sub-40Hz boost & crisp upper harmonic shimmer
  electronic: [5, 5, 5, 4, 3, 2, 1, 0, -1, -2, -2, -1, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 4, 4]
};

export function createDefaultEqSettings(): EqSettings {
  return {
    enabled: true,
    preset: 'flat',
    bands: EQ_PRESETS.flat.slice(),
    preamp: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    surround: 0,
    balance: 0
  };
}

/**
 * Web Audio API 24-Band Parametric Equalizer + Preamp + Bass/Mid/Treble + Surround + Balance Engine.
 */
export class EqualizerAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private midNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private balanceNode: StereoPannerNode | null = null;

  // Surround Haas/Mid-Side stereo width enhancer nodes
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private invertGain: GainNode | null = null;

  private connectedElement: HTMLAudioElement | null = null;
  private currentSettings: EqSettings = createDefaultEqSettings();

  public initAndConnect(audioEl: HTMLAudioElement): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.connectedElement === audioEl && this.sourceNode) {
      return this.ctx;
    }

    // Build graph once for this HTMLAudioElement
    this.connectedElement = audioEl;
    this.sourceNode = this.ctx.createMediaElementSource(audioEl);
    this.preampNode = this.ctx.createGain();

    this.filters = EQ_BAND_FREQUENCIES.map((freq, idx) => {
      const f = this.ctx!.createBiquadFilter();
      if (idx === 0) f.type = 'lowshelf';
      else if (idx === EQ_BAND_FREQUENCIES.length - 1) f.type = 'highshelf';
      else {
        f.type = 'peaking';
        f.Q.value = 3.2;
      }
      f.frequency.value = freq;
      f.gain.value = 0;
      return f;
    });

    this.bassNode = this.ctx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 110;

    this.midNode = this.ctx.createBiquadFilter();
    this.midNode.type = 'peaking';
    this.midNode.frequency.value = 1000;
    this.midNode.Q.value = 0.85;

    this.trebleNode = this.ctx.createBiquadFilter();
    this.trebleNode.type = 'highshelf';
    this.trebleNode.frequency.value = 6000;

    this.balanceNode = this.ctx.createStereoPanner();

    // Surround soundstage splitter/merger
    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();
    this.splitter = this.ctx.createChannelSplitter(2);
    this.merger = this.ctx.createChannelMerger(2);
    this.delayLeft = this.ctx.createDelay(0.05);
    this.delayRight = this.ctx.createDelay(0.05);
    this.delayLeft.delayTime.value = 0.011;
    this.delayRight.delayTime.value = 0.017;
    this.invertGain = this.ctx.createGain();
    this.invertGain.gain.value = -0.5;

    // Chain: source -> preamp -> 24 bands -> bass -> mid -> treble -> balance -> (dry + surround wet) -> destination
    let head: AudioNode = this.sourceNode;
    head.connect(this.preampNode);
    head = this.preampNode;

    for (const band of this.filters) {
      head.connect(band);
      head = band;
    }

    head.connect(this.bassNode);
    this.bassNode.connect(this.midNode);
    this.midNode.connect(this.trebleNode);
    this.trebleNode.connect(this.balanceNode);

    // Dry path
    this.balanceNode.connect(this.dryGain);
    this.dryGain.connect(this.ctx.destination);

    // Surround cross-delayed stereo width wet path
    this.balanceNode.connect(this.splitter);
    this.splitter.connect(this.delayLeft, 1); // Right -> Left cross delay
    this.splitter.connect(this.delayRight, 0); // Left -> Right cross delay
    this.delayLeft.connect(this.invertGain);
    this.invertGain.connect(this.merger, 0, 0);
    this.delayRight.connect(this.merger, 0, 1);
    this.merger.connect(this.wetGain);
    this.wetGain.connect(this.ctx.destination);

    this.applySettings(this.currentSettings);
    return this.ctx;
  }

  public async resumeContext(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  public applySettings(settings: EqSettings): void {
    this.currentSettings = {
      ...settings,
      bands: settings.bands.slice()
    };

    if (!this.ctx || !this.preampNode) return;
    const now = this.ctx.currentTime;
    const active = settings.enabled;

    // Preamp dB to linear gain
    const preampDb = active ? settings.preamp : 0;
    const preampLinear = Math.pow(10, preampDb / 20);
    this.preampNode.gain.setTargetAtTime(preampLinear, now, 0.02);

    // 24 bands
    this.filters.forEach((filter, idx) => {
      const gain = active ? (settings.bands[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(gain, now, 0.02);
    });

    // Bass / Mid / Treble
    this.bassNode?.gain.setTargetAtTime(active ? settings.bass : 0, now, 0.02);
    this.midNode?.gain.setTargetAtTime(active ? settings.mid : 0, now, 0.02);
    this.trebleNode?.gain.setTargetAtTime(active ? settings.treble : 0, now, 0.02);

    // Balance (-1 .. +1)
    this.balanceNode?.pan.setTargetAtTime(active ? settings.balance : 0, now, 0.02);

    // Surround (0 .. 100)
    const surroundNorm = active ? Math.max(0, Math.min(1, settings.surround / 100)) : 0;
    this.dryGain?.gain.setTargetAtTime(1 - surroundNorm * 0.15, now, 0.02);
    this.wetGain?.gain.setTargetAtTime(surroundNorm * 0.42, now, 0.02);
  }
}
