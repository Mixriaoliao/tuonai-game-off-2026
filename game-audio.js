'use strict';

let localClips;
function registerGameSounds(clips) { localClips = clips; }

const gameAudio = {
  buffers: new Map(),
  context: null,
  master: null,
  loading: null,
  muted: false,
  ready: false,

  attach(context) {
    if (!context || this.context) return;
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : .80;
    this.master.connect(context.destination);
    const bank = document.documentElement.lang === 'zh-CN'
      ? 'assets/audio/bank.zh.js'
      : 'assets/audio/bank.js';
    this.loading = localScript(bank).then(async () => {
      const entries = Object.entries(localClips || {});
      await Promise.allSettled(entries.map(async ([key, base64]) => {
        const buffer = Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer;
        this.buffers.set(key, await context.decodeAudioData(buffer));
      }));
      localClips = null;
      this.ready = this.buffers.size === entries.length;
    }).catch(() => {});
  },

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : .80;
    try { localStorage.setItem('tuonai-muted', this.muted ? '1' : '0'); } catch {}
    return this.muted;
  },

  play(key, volume = .50, rate = 1, delay = 0) {
    const context = this.context;
    const buffer = this.buffers.get(key);
    if (this.muted || !buffer || context.state !== 'running') return null;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    const at = context.currentTime + delay;
    source.start(at);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    return {
      position: () => Math.max(0, (context.currentTime - at) * rate),
      stop: () => { try { source.stop(); } catch {} }
    };
  }
};

try { gameAudio.muted = localStorage.getItem('tuonai-muted') === '1'; } catch {}
