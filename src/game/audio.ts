import type { WeaponId } from '../shared/types';
import { AUDIO_WAV_PATHS, type AudioAssetKey } from './assetsConfig';
import { getCustomAssetEntry } from './customAssetsStore';

class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicInterval: number | null = null;
  private musicStep = 0;

  private wavBuffers = new Map<AudioAssetKey, AudioBuffer>();
  private wavPreloadStarted = false;
  private bgmSource: AudioBufferSourceNode | null = null;

  public sfxEnabled = true;
  public musicEnabled = true;
  public voiceEnabled = true;
  private musicMode: 'off' | 'lobby' | 'combat' = 'off';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.8;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.85 : 0;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.28 : 0;
      this.musicGain.connect(this.masterGain);

      // Reusable 1.5s white noise buffer fallback
      const length = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.wavPreloadStarted) {
      this.wavPreloadStarted = true;
      void this.preloadAllWavAssets();
    }
    return this.ctx;
  }

  private async preloadAllWavAssets(): Promise<void> {
    const entries = Object.entries(AUDIO_WAV_PATHS) as Array<[AudioAssetKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const custom = getCustomAssetEntry(key);
          let arrayBuf: ArrayBuffer;
          if (custom) {
            arrayBuf = custom.buffer;
          } else {
            const res = await fetch(url);
            if (!res.ok) return;
            arrayBuf = await res.arrayBuffer();
          }
          const ctx = this.ctx;
          if (!ctx) return;
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          this.wavBuffers.set(key, decoded);

          // If this was the currently active BGM mode running on fallback synth, switch seamlessly to WAV loop
          if (
            (key === 'bgm_lobby' && this.musicMode === 'lobby') ||
            (key === 'bgm_combat' && this.musicMode === 'combat')
          ) {
            this.tryStartWavBgmLoop(this.musicMode);
          }
        } catch {
          // Keep procedural fallback if custom WAV is missing or invalid
        }
      })
    );
  }

  private playWavBuffer(key: AudioAssetKey, volume = 1, pitchJitter = 0): boolean {
    const ctx = this.ensureContext();
    const buf = this.wavBuffers.get(key);
    if (!ctx || !this.sfxGain || !buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (pitchJitter > 0) {
        src.playbackRate.value = 1 + (Math.random() - 0.5) * pitchJitter;
      }
      const g = ctx.createGain();
      g.gain.value = Math.max(0.02, Math.min(1.2, volume));
      src.connect(g);
      g.connect(this.sfxGain);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  private stopWavBgmLoop(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
      this.bgmSource = null;
    }
  }

  private tryStartWavBgmLoop(mode: 'lobby' | 'combat'): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return false;
    const key: AudioAssetKey = mode === 'combat' ? 'bgm_combat' : 'bgm_lobby';
    const buf = this.wavBuffers.get(key);
    if (!buf) return false;

    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    this.stopWavBgmLoop();

    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.musicGain);
      src.start();
      this.bgmSource = src;
      return true;
    } catch {
      return false;
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.85 : 0, this.ctx.currentTime, 0.04);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.28 : 0, this.ctx.currentTime, 0.08);
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
  }

  public startMusic(mode: 'lobby' | 'combat'): void {
    if (this.musicMode === mode && (this.bgmSource !== null || this.musicInterval !== null)) {
      return;
    }
    this.musicMode = mode;
    this.ensureContext();
    this.stopWavBgmLoop();
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }

    if (this.tryStartWavBgmLoop(mode)) {
      return;
    }

    // Fallback procedural synth until WAV buffer finishes loading
    const stepMs = mode === 'combat' ? 210 : 320;
    const bassNotes =
      mode === 'combat'
        ? [55, 55, 65.41, 55, 73.42, 55, 61.74, 49]
        : [55, 0, 55, 65.41, 49, 0, 61.74, 0];

    this.musicInterval = window.setInterval(() => {
      if (!this.musicEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.musicGain || ctx.state !== 'running') return;

      const t = ctx.currentTime;
      const idx = this.musicStep % bassNotes.length;
      const freq = bassNotes[idx];

      if (freq > 0) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(mode === 'combat' ? 280 : 190, t);
        filter.frequency.exponentialRampToValueAtTime(80, t + stepMs / 1000);

        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(mode === 'combat' ? 0.24 : 0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + (stepMs / 1000) * 0.92);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + stepMs / 1000);
      }

      if (idx === 0) {
        const chord = mode === 'combat' ? [220, 261.63, 329.63] : [164.81, 220, 246.94];
        for (const cf of chord) {
          const pad = ctx.createOscillator();
          const pg = ctx.createGain();
          pad.type = 'triangle';
          pad.frequency.setValueAtTime(cf, t);
          pg.gain.setValueAtTime(0.001, t);
          pg.gain.linearRampToValueAtTime(0.045, t + 0.35);
          pg.gain.exponentialRampToValueAtTime(0.001, t + (stepMs * 7.5) / 1000);
          pad.connect(pg);
          pg.connect(this.musicGain);
          pad.start(t);
          pad.stop(t + (stepMs * 8) / 1000);
        }
      }

      this.musicStep++;
    }, stepMs);
  }

  public stopMusic(): void {
    this.musicMode = 'off';
    this.stopWavBgmLoop();
    if (this.musicInterval !== null) {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  public playWeaponFire(weapon: WeaponId, distanceAttenuation = 1): void {
    if (!this.sfxEnabled) return;
    const vol = Math.max(0.05, Math.min(1, distanceAttenuation));
    if (weapon === 'bomb') {
      this.playThrowBomb(vol);
      return;
    }
    const assetKey: AudioAssetKey =
      weapon === 'kukri' ? 'slash_kukri' : (`shot_${weapon}` as AudioAssetKey);

    if (this.playWavBuffer(assetKey, vol, 0.07)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;

    const t = ctx.currentTime;
    if (weapon === 'shotgun' || weapon === 'shotgun_auto') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(weapon === 'shotgun_auto' ? 2800 : 2400, t);
      bp.frequency.exponentialRampToValueAtTime(220, t + 0.32);

      const ng = ctx.createGain();
      ng.gain.setValueAtTime((weapon === 'shotgun_auto' ? 0.65 : 0.78) * vol, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.36);
    } else if (weapon === 'smg' || weapon === 'p90') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(weapon === 'p90' ? 2250 : 1850, t);
      bp.Q.value = 0.85;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.42 * vol, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.095);
    } else if (weapon === 'assault_aug' || weapon === 'assault_ak') {
      const isAk = weapon === 'assault_ak';
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isAk ? 3100 : 3800, t);
      lp.frequency.exponentialRampToValueAtTime(260, t + 0.15);

      const ng = ctx.createGain();
      ng.gain.setValueAtTime((isAk ? 0.62 : 0.54) * vol, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.17);
    } else if (weapon === 'sniper' || weapon === 'sniper_semi') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(4800, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + (weapon === 'sniper' ? 0.65 : 0.42));

      const ng = ctx.createGain();
      ng.gain.setValueAtTime((weapon === 'sniper' ? 0.9 : 0.72) * vol, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + (weapon === 'sniper' ? 0.68 : 0.45));
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.7);
    } else {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, t);
      bp.frequency.exponentialRampToValueAtTime(3200, t + 0.08);
      bp.frequency.exponentialRampToValueAtTime(650, t + 0.18);
      bp.Q.value = 1.6;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.01, t);
      ng.gain.linearRampToValueAtTime(0.45 * vol, t + 0.05);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.21);
    }
  }

  private playMechanicalClick(when: number, freq: number, gainVal: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, when + 0.035);
    g.gain.setValueAtTime(gainVal, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.04);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(when);
    osc.stop(when + 0.045);
  }

  public playReload(): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('reload', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playMechanicalClick(t, 720, 0.18);
    this.playMechanicalClick(t + 0.45, 1100, 0.22);
    this.playMechanicalClick(t + 0.95, 1480, 0.2);
  }

  public playWeaponSwitch(): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('weapon_switch', 0.65)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playMechanicalClick(ctx.currentTime, 1300, 0.14);
  }

  public playFootstep(sprint = false): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('footstep', sprint ? 0.55 : 0.35, 0.14)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(sprint ? 95 : 75, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.065);
    g.gain.setValueAtTime(sprint ? 0.14 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.075);
  }

  public playHitmarker(headshot = false): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer(headshot ? 'hitmarker_head' : 'hitmarker', 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(headshot ? 2100 : 1400, t);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 950 : 620, t + 0.055);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playThrowBomb(volume = 0.9): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('throw_bomb', volume, 0.04)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28 * volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(t);
    o.stop(t + 0.25);
  }

  public playExplodeBomb(volume = 1): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('explode_bomb', volume, 0.03)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(80, t + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.85 * volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    noise.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    noise.start(t);
    noise.stop(t + 0.72);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.45);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.55 * volume, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(og);
    og.connect(this.sfxGain);
    o.start(t);
    o.stop(t + 0.52);
  }

  public playKillConfirm(): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('kill_confirm', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    [880, 1318.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.07);
      g.gain.setValueAtTime(0.22, t + idx * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.07 + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.17);
    });
  }

  public playDamageTaken(): void {
    if (!this.sfxEnabled) return;
    if (this.playWavBuffer('damage_taken', 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playUiClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playMechanicalClick(ctx.currentTime, 1550, 0.08);
  }

  public announceVoice(phrase: string): void {
    if (!this.voiceEnabled) return;
    const ctx = this.ensureContext();
    if (ctx && this.sfxGain) {
      this.playMechanicalClick(ctx.currentTime, 2400, 0.07);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(phrase);
        utter.rate = 1.08;
        utter.pitch = 0.85;
        utter.volume = 0.85;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors on restricted WebViews
      }
    }
  }

  public async reloadCustomAsset(key: AudioAssetKey): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const custom = getCustomAssetEntry(key);
      let arrayBuf: ArrayBuffer | null = null;
      if (custom) {
        arrayBuf = custom.buffer;
      } else {
        const res = await fetch(AUDIO_WAV_PATHS[key]);
        if (res.ok) {
          arrayBuf = await res.arrayBuffer();
        }
      }
      if (arrayBuf) {
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.wavBuffers.set(key, decoded);
      } else {
        this.wavBuffers.delete(key);
      }
      if (key === 'bgm_lobby' && this.musicMode === 'lobby') {
        this.tryStartWavBgmLoop('lobby');
      } else if (key === 'bgm_combat' && this.musicMode === 'combat') {
        this.tryStartWavBgmLoop('combat');
      }
    } catch {
      // Keep fallback synth if invalid audio file
    }
  }

  public async reloadAllAssets(): Promise<void> {
    this.wavBuffers.clear();
    await this.preloadAllWavAssets();
  }

  public previewAsset(key: AudioAssetKey): void {
    this.ensureContext();
    if (!this.playWavBuffer(key, 0.9)) {
      if (key.startsWith('shot_')) {
        this.playWeaponFire(key.replace('shot_', '') as WeaponId, 1);
      } else if (key === 'slash_kukri') {
        this.playWeaponFire('kukri', 1);
      } else if (key === 'throw_bomb') {
        this.playThrowBomb(1);
      } else if (key === 'explode_bomb') {
        this.playExplodeBomb(1);
      } else if (key === 'reload') {
        this.playReload();
      } else if (key === 'weapon_switch') {
        this.playWeaponSwitch();
      } else if (key === 'footstep') {
        this.playFootstep(false);
      } else if (key === 'hitmarker') {
        this.playHitmarker(false);
      } else if (key === 'hitmarker_head') {
        this.playHitmarker(true);
      } else if (key === 'kill_confirm') {
        this.playKillConfirm();
      } else if (key === 'damage_taken') {
        this.playDamageTaken();
      } else {
        this.playUiClick();
      }
    }
  }
}

export const soundEngine = new TacticalAudioEngine();
