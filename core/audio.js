// =====================================================================================
// # AUDIO SYNTHESIZER & MUSIC ENGINE (web/src/audio.js)
//   WHAT : Combines Web Audio API procedural sound effects (no SFX files needed) with
//          HTML5 <audio> playback for looping background music (`assets/war.mp3`).
//   WHY  : Keeps the GitHub Pages bundle tiny while giving tactile retro feedback for
//          typewriter blips, radio chimes, footsteps, engine surges, and door impacts.
// =====================================================================================

export class RetroSoundBank {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.bgmOn = true;
    this.unlocked = false;

    this.introAudioEl = null;
    this.bgmEl = null;
    this.introReady = false;
    this.bgmReady = false;
  }

  // -----------------------------------------------------------------------------------
  // ## initMedia() — ATTACH OPTIONAL <audio> ELEMENTS
  //   WHAT : Creates looped background music and optional intro audio elements.
  //   USES : HTMLAudioElement, `canplaythrough` listener.
  //   WHY  : Guards on truthy URLs so passing `null` for removed intro audio is safe.
  // -----------------------------------------------------------------------------------
  initMedia(bgmUrl, introAudioUrl) {
    if (bgmUrl) {
      this.bgmEl = new Audio(bgmUrl);
      this.bgmEl.loop = true;
      this.bgmEl.preload = 'auto';
      this.bgmEl.volume = 0.14;
      this.bgmEl.addEventListener('canplaythrough', () => { this.bgmReady = true; }, { once: true });
    }
    if (introAudioUrl) {
      this.introAudioEl = new Audio(introAudioUrl);
      this.introAudioEl.loop = false;
      this.introAudioEl.preload = 'auto';
      this.introAudioEl.volume = 0.82;
      this.introAudioEl.addEventListener('canplaythrough', () => { this.introReady = true; }, { once: true });
    }
  }

  // -----------------------------------------------------------------------------------
  // ## unlock() — BROWSER AUTOPLAY GATE UNLOCK
  //   WHAT : Lazily creates and resumes `AudioContext` on the first key/pointer gesture.
  //   USES : `window.AudioContext || window.webkitAudioContext`, `ctx.resume()`.
  //   WHY  : Modern browsers suspend audio until the user interacts with the page; calling
  //          unlock() inside InputManager ensures SFX play immediately on first action.
  // -----------------------------------------------------------------------------------
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  // -----------------------------------------------------------------------------------
  // ## playTone() — PROCEDURAL RETRO SFX GENERATOR
  //   WHAT : Synthesizes named effects: `blip`, `radio`, `step`, `engineSurge`, `explosion`.
  //   USES : `ctx.createOscillator()`, `ctx.createGain()`, `ctx.createBuffer()` (noise),
  //          `ctx.createBiquadFilter()` (low-pass rumble for explosions).
  //   WHY  : Zero network requests for SFX; pitch multiplier varies repeated sounds.
  //   HOW  : Schedules frequency/amplitude ramps relative to `ctx.currentTime` and stops
  //          the node cleanly after its envelope finishes so memory never leaks.
  // -----------------------------------------------------------------------------------
  playTone(name, pitch = 1.0) {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (name === 'blip') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(780 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.045);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (name === 'radio') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 * pitch, now);
      osc.frequency.setValueAtTime(1240 * pitch, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (name === 'step') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
    } else if (name === 'engineSurge') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95 * pitch, now);
      osc.frequency.linearRampToValueAtTime(190 * pitch, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(82 * pitch, now + 0.75);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.8);
    } else if (name === 'explosion') {
      // Filtered noise burst for door bash / thermal alert
      const len = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.max(0, 1 - i / len);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(420 * pitch, now);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(filt).connect(gain).connect(ctx.destination);
      src.start(now);
      osc.disconnect();
    }
  }

  // -----------------------------------------------------------------------------------
  // ## updateBgm() / updateIntroAudio() / pause / restart / stopLoops()
  //   WHAT : Safely syncs `<audio>` element volume and play/pause state with `bgmOn`/`sfxOn`.
  //   USES : `.play().catch(() => {})` so blocked autoplay promises never crash the loop.
  //   WHY  : Respects user [M] mute toggle and cleanly stops looping tracks on pause/end.
  // -----------------------------------------------------------------------------------
  updateBgm(bgmVol = 0.14) {
    if (!this.bgmEl) return;
    if (!this.bgmOn || bgmVol <= 0.001) {
      if (!this.bgmEl.paused) this.bgmEl.pause();
      return;
    }
    this.bgmEl.volume = Math.max(0, Math.min(1, bgmVol));
    if (this.unlocked && this.bgmEl.paused) {
      this.bgmEl.play().catch(() => {});
    }
  }

  updateIntroAudio(vol = 0.82, startFromZero = false) {
    if (!this.introAudioEl) return;
    if (!this.sfxOn || vol <= 0.001) {
      if (!this.introAudioEl.paused) this.introAudioEl.pause();
      return;
    }
    this.introAudioEl.volume = Math.max(0, Math.min(1, vol));
    if (startFromZero) {
      try { this.introAudioEl.currentTime = 0; } catch (_) {}
    }
    if (this.unlocked && this.introAudioEl.paused) {
      this.introAudioEl.play().catch(() => {});
    }
  }

  pauseIntroAudio() {
    if (this.introAudioEl && !this.introAudioEl.paused) {
      this.introAudioEl.pause();
    }
  }

  restartIntroAudio() {
    if (this.introAudioEl) {
      this.introAudioEl.pause();
      try { this.introAudioEl.currentTime = 0; } catch (_) {}
    }
  }

  stopLoops() {
    this.pauseIntroAudio();
    if (this.bgmEl && !this.bgmEl.paused) this.bgmEl.pause();
  }
}
