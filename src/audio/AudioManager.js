import { CDN_TRACKS } from './musicTracks.js';

const TRACK_TIMEOUT_MS = 15000;

// Perceptual balance: music files are mastered loud (RMS ~0.20), while the
// synthesized effects use modest peak envelopes. The SFX bus therefore runs
// hotter than the music bus so equal slider values sound comparably loud.
// The master compressor still guards against clipping when effects overlap.
const SFX_BUS_GAIN = 2.2;
const SFX_BUS_MAX = 2.4;

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Web Audio powered audio system.
 * Music is decoded from the remote CDN with graceful failure; effects are synthesized
 * locally so weapons and explosions never depend on the network.
 */
export class AudioManager {
  constructor(settings) {
    this.settings = { ...settings };
    this.ctx = null;
    this.unlocked = false;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.source = null;
    this.fadeNode = null;
    this.currentBuffer = null;
    this.currentUrl = '';
    this.startedAt = 0;
    this.musicOffset = 0;
    this.musicDuration = 0;
    this.playing = false;
    this.loading = false;
    this.desired = false;
    this.userPaused = false;

    this.order = shuffle(CDN_TRACKS);
    this.orderIndex = -1;
    this.failedTracks = new Set();
    this.musicUnavailable = false;
  }

  async unlock() {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this._buildGraph();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.unlocked = true;
      if (this.settings.music && !this.userPaused) {
        this.desired = true;
        if (!this.playing && !this.loading) this._playNextTrack();
      }
    } catch (error) {
      console.warn('[audio] Audio context unavailable', error);
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -8;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.22;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.settings.music ? this.settings.musicVolume : 0;

    // SFX bus compensates the loudness-normalized music tracks: synthesized
    // effects sit well below a mastered track at the same slider value.
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.settings.sfx ? this.settings.sfxVolume * SFX_BUS_GAIN : 0;

    this.musicGain.connect(this.master);
    this.sfxGain.connect(this.master);
    this.master.connect(compressor);
    compressor.connect(ctx.destination);

    this.noiseBuffer = this._createNoiseBuffer();
  }

  _createNoiseBuffer() {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  applySettings(settings) {
    const previousMusic = this.settings.music;
    this.settings = { ...settings };
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.settings.music ? this.settings.musicVolume : 0, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(
      this.settings.sfx ? Math.min(this.settings.sfxVolume * SFX_BUS_GAIN, SFX_BUS_MAX) : 0,
      now,
      0.05
    );

    if (this.settings.music && !previousMusic) {
      this.desired = true;
      this.userPaused = false;
      if (!this.playing && !this.loading) this._playNextTrack();
    } else if (!this.settings.music && previousMusic) {
      this.desired = false;
      this._stopSource();
      this.playing = false;
    }
  }

  startMusic() {
    if (!this.ctx || this.userPaused) return;
    this.desired = this.settings.music;
    if (this.desired && !this.playing && !this.loading) this._playNextTrack();
  }

  pauseMusic() {
    this.userPaused = true;
    if (this.source) {
      this.musicOffset = Math.max(0, this.ctx.currentTime - this.startedAt);
      this._stopSource();
    }
    this.playing = false;
  }

  resumeMusic() {
    if (!this.settings.music) {
      this.userPaused = false;
      return;
    }
    this.userPaused = false;
    this.desired = true;
    if (this.playing) return;
    if (this.currentBuffer) {
      const offset = Math.min(this.musicOffset, Math.max(0, this.currentBuffer.duration - 0.25));
      this._startSource(offset);
    } else if (!this.loading) {
      this._playNextTrack();
    }
  }

  async _playNextTrack() {
    if (!this.ctx || this.loading || !this.desired) return;
    this.loading = true;

    for (let attempt = 0; attempt < CDN_TRACKS.length; attempt += 1) {
      if (!this.desired) break;
      this.orderIndex = (this.orderIndex + 1) % this.order.length;
      const url = this.order[this.orderIndex];
      if (this.failedTracks.has(url)) continue;

      try {
        const buffer = await this._loadBuffer(url);
        if (!this.desired || this.userPaused) {
          this.loading = false;
          return;
        }
        this.currentBuffer = buffer;
        this.currentUrl = url;
        this.musicOffset = 0;
        this.musicDuration = buffer.duration;
        this.loading = false;
        this._startSource(0);
        return;
      } catch (error) {
        this.failedTracks.add(url);
        console.warn('[audio] Unable to load track, skipping:', url, error?.message ?? error);
      }
    }

    this.loading = false;
    this.musicUnavailable = this.failedTracks.size >= CDN_TRACKS.length;
    if (this.musicUnavailable) {
      console.info('[audio] Music is unavailable right now; the game will continue without it.');
    }
  }

  async _loadBuffer(url) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), TRACK_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal, mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const arrayBuffer = await response.arrayBuffer();
      return await this.ctx.decodeAudioData(arrayBuffer);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  _startSource(offset = 0) {
    if (!this.ctx || !this.currentBuffer || !this.desired || this.userPaused) return;
    this._stopSource();

    const source = this.ctx.createBufferSource();
    source.buffer = this.currentBuffer;
    const fade = this.ctx.createGain();
    const now = this.ctx.currentTime;

    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.exponentialRampToValueAtTime(1, now + 1.4);

    source.connect(fade);
    fade.connect(this.musicGain);
    source.onended = () => {
      if (this.source !== source) return;
      this.playing = false;
      this.source = null;
      this.currentBuffer = null;
      this.musicOffset = 0;
      if (this.desired && !this.userPaused) this._playNextTrack();
    };

    try {
      source.start(0, offset);
    } catch {
      this.playing = false;
      return;
    }

    this.source = source;
    this.fadeNode = fade;
    this.startedAt = this.ctx.currentTime - offset;
    this.playing = true;
  }

  _stopSource() {
    if (!this.source) return;
    const source = this.source;
    const fade = this.fadeNode;
    this.source = null;
    this.fadeNode = null;
    source.onended = null;

    if (fade && this.ctx) {
      const now = this.ctx.currentTime;
      fade.gain.cancelScheduledValues(now);
      fade.gain.setValueAtTime(Math.max(0.0001, fade.gain.value), now);
      fade.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    }

    try {
      source.stop(this.ctx.currentTime + 0.4);
    } catch {
      /* already stopped */
    }
  }

  /* ------------------------------- effects ------------------------------- */

  play(name, options = {}) {
    if (!this.ctx || !this.settings.sfx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    switch (name) {
      case 'shoot': {
        const mode = options.mode ?? 1;
        const base = mode === 3 ? 1020 : mode === 2 ? 880 : 760;
        this._tone(base, base * 0.52, 0.075, { type: 'triangle', gain: 0.3 });
        this._tone(base * 1.9, base * 1.1, 0.05, { type: 'square', gain: 0.09 });
        if (mode === 3) this._noise(0.06, { gain: 0.14, freqStart: 2600, freqEnd: 900, type: 'highpass' });
        break;
      }
      case 'enemyHit':
        this._tone(340, 170, 0.08, { type: 'square', gain: 0.18 });
        this._noise(0.08, { gain: 0.2, freqStart: 2400, freqEnd: 800, type: 'highpass' });
        break;
      case 'enemyExplode':
        this._noise(0.42, { gain: 0.42, freqStart: 2000, freqEnd: 180, type: 'lowpass' });
        this._tone(150, 48, 0.4, { type: 'triangle', gain: 0.3 });
        break;
      case 'playerExplode':
        this._noise(0.9, { gain: 0.55, freqStart: 1500, freqEnd: 70, type: 'lowpass' });
        this._tone(120, 28, 0.9, { type: 'sawtooth', gain: 0.32 });
        this._tone(60, 25, 1.1, { type: 'sine', gain: 0.38, delay: 0.05 });
        break;
      case 'enemyShot':
        this._tone(660, 260, 0.15, { type: 'sine', gain: 0.1 });
        break;
      case 'dive':
        this._tone(980, 280, 0.32, { type: 'sine', gain: 0.09 });
        break;
      case 'missileLaunch':
        this._tone(170, 1150, 0.42, { type: 'sawtooth', gain: 0.22 });
        this._noise(0.4, { gain: 0.16, freqStart: 350, freqEnd: 2800, type: 'bandpass' });
        break;
      case 'missileExplode':
        this._noise(1.1, { gain: 0.6, freqStart: 1300, freqEnd: 55, type: 'lowpass' });
        this._tone(110, 28, 1.05, { type: 'sine', gain: 0.5 });
        this._noise(0.22, { gain: 0.24, freqStart: 4200, freqEnd: 900, type: 'highpass' });
        this._tone(320, 60, 0.35, { type: 'square', gain: 0.14, delay: 0.04 });
        break;
      case 'pickup':
        [660, 880, 1320].forEach((freq, index) => {
          this._tone(freq, freq, 0.16, { type: 'triangle', gain: 0.22, delay: index * 0.075 });
        });
        break;
      case 'extraLife':
        [523, 659, 784, 1047, 1319].forEach((freq, index) => {
          this._tone(freq, freq, 0.3, { type: 'triangle', gain: 0.2, delay: index * 0.09 });
          this._tone(freq * 2, freq * 2, 0.18, { type: 'sine', gain: 0.08, delay: index * 0.09 });
        });
        break;
      case 'menu':
        this._tone(940, 620, 0.07, { type: 'sine', gain: 0.14 });
        break;
      case 'start':
        this._tone(220, 880, 0.45, { type: 'triangle', gain: 0.2 });
        this._tone(440, 1320, 0.4, { type: 'sine', gain: 0.11, delay: 0.08 });
        break;
      case 'levelClear':
        [440, 554, 659, 880, 1108].forEach((freq, index) => {
          this._tone(freq, freq, 0.28, { type: 'triangle', gain: 0.18, delay: index * 0.1 });
        });
        break;
      case 'bossAlert':
        this._tone(130, 58, 0.75, { type: 'sawtooth', gain: 0.26 });
        this._tone(260, 130, 0.55, { type: 'square', gain: 0.12, delay: 0.16 });
        this._noise(0.7, { gain: 0.16, freqStart: 700, freqEnd: 120, type: 'lowpass', delay: 0.08 });
        break;
      case 'bossExplode':
        this._noise(1.6, { gain: 0.62, freqStart: 1600, freqEnd: 45, type: 'lowpass' });
        this._tone(92, 24, 1.5, { type: 'sine', gain: 0.5 });
        this._tone(184, 42, 0.9, { type: 'sawtooth', gain: 0.22, delay: 0.08 });
        this._noise(0.5, { gain: 0.26, freqStart: 5200, freqEnd: 800, type: 'highpass' });
        break;
      case 'gameOver':
        [392, 330, 262, 196, 147].forEach((freq, index) => {
          this._tone(freq, freq * 0.98, 0.45, { type: 'triangle', gain: 0.18, delay: index * 0.16 });
        });
        break;
      default:
        break;
    }
  }

  _tone(freq, endFreq, duration, { type = 'sine', gain = 0.1, delay = 0, attack = 0.006 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(envelope);
    envelope.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  _noise(duration, { gain = 0.1, freqStart = 1200, freqEnd = 200, type = 'lowpass', delay = 0 } = {}) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const envelope = ctx.createGain();

    source.buffer = this.noiseBuffer;
    filter.type = type;
    filter.frequency.setValueAtTime(freqStart, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);

    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.sfxGain);
    source.start(start);
    source.stop(start + duration + 0.02);
  }
}
