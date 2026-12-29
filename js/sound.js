// 100% Web Audio API synthesized SFX for Dragon Sneak — zero audio files.
// Synthesizes all 20 SFX listed in GDD Section 9 using oscillators + a cached white-noise buffer.
(function (global) {
  'use strict';

  let ctx = null;
  let noiseBuf = null;
  let muted = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try { ctx.resume(); } catch (_) {}
      }
      return ctx;
    }
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function getNoiseBuffer(c) {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(c.sampleRate * 1.2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function init() {
    ensureContext();
  }

  function setMuted(m) {
    muted = Boolean(m);
  }

  function isMuted() {
    return muted;
  }

  function tone(c, freq, freqEnd, start, dur, type, vol) {
    const t0 = c.currentTime + (start || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (freqEnd && freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.14, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(c, filterType, freq, freqEnd, q, start, dur, vol) {
    const t0 = c.currentTime + (start || 0);
    const src = c.createBufferSource();
    src.buffer = getNoiseBuffer(c);
    const filt = c.createBiquadFilter();
    filt.type = filterType || 'bandpass';
    filt.frequency.setValueAtTime(Math.max(80, freq), t0);
    if (freqEnd && freqEnd !== freq) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t0 + dur);
    }
    filt.Q.setValueAtTime(q || 1.2, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol || 0.12, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  const ELEMENT_PITCH = {
    earth: 196,
    water: 392,
    fire:  523.25,
    wind:  659.25,
    star:  783.99,
  };

  const BIOME_STEP = {
    earth: 145,
    water: 240,
    fire:  175,
    wind:  290,
    star:  340,
    camp:  190,
    lair:  155,
  };

  function play(name, opt) {
    if (muted) return;
    const c = ctx;
    // Do not auto-error before user gesture; attempt unlock safely only if AudioContext exists.
    if (!c) return;
    if (c.state === 'suspended') {
      try { c.resume().catch(() => {}); } catch (_) {}
      return;
    }
    const o = opt || {};

    try {
      switch (name) {
        case 'step': {
          const base = BIOME_STEP[o.biome] || 180;
          const jitter = 0.92 + Math.random() * 0.16;
          tone(c, base * jitter, base * 0.65 * jitter, 0, 0.06, 'triangle', 0.045);
          if (o.biome === 'water') noise(c, 'bandpass', 900, 480, 2.5, 0, 0.06, 0.03);
          break;
        }
        case 'ability_earth': {
          tone(c, 130, 52, 0, 0.22, 'triangle', 0.24);
          noise(c, 'lowpass', 620, 180, 1.0, 0.02, 0.18, 0.16);
          tone(c, 92, 60, 0.09, 0.09, 'square', 0.06);
          break;
        }
        case 'ability_water': {
          tone(c, 320, 740, 0, 0.14, 'sine', 0.12);
          tone(c, 460, 920, 0.06, 0.12, 'sine', 0.09);
          noise(c, 'bandpass', 1100, 2400, 2.2, 0, 0.24, 0.11);
          break;
        }
        case 'ability_fire': {
          noise(c, 'bandpass', 360, 1400, 0.9, 0, 0.26, 0.16);
          tone(c, 220, 580, 0.02, 0.18, 'sawtooth', 0.055);
          tone(c, 880, 1320, 0.1, 0.09, 'triangle', 0.06);
          break;
        }
        case 'ability_wind': {
          noise(c, 'highpass', 900, 2600, 1.6, 0, 0.3, 0.12);
          tone(c, 587, 880, 0.04, 0.22, 'sine', 0.09);
          tone(c, 880, 1175, 0.12, 0.18, 'triangle', 0.06);
          break;
        }
        case 'ability_star': {
          const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
          notes.forEach((f, i) => tone(c, f, f * 1.01, i * 0.045, 0.28, 'sine', 0.085));
          break;
        }
        case 'collect': {
          tone(c, 523.25, 659.25, 0, 0.09, 'triangle', 0.13);
          tone(c, 783.99, 1046.5, 0.06, 0.14, 'sine', 0.12);
          break;
        }
        case 'quest_done': {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            tone(c, f, f, i * 0.075, 0.24, 'triangle', 0.13);
          });
          break;
        }
        case 'momma_snore': {
          tone(c, 98, 72, 0, 0.42, 'sine', 0.08);
          noise(c, 'lowpass', 260, 180, 2.0, 0.04, 0.35, 0.03);
          break;
        }
        case 'momma_wake': {
          tone(c, 392, 420, 0, 0.1, 'triangle', 0.13);
          tone(c, 587.33, 659.25, 0.11, 0.14, 'triangle', 0.14);
          break;
        }
        case 'momma_spot': {
          // Goofy cartoon boing-honk — never scary!
          tone(c, 220, 520, 0, 0.14, 'sawtooth', 0.09);
          tone(c, 420, 190, 0.11, 0.18, 'triangle', 0.16);
          tone(c, 330, 480, 0.22, 0.12, 'square', 0.05);
          break;
        }
        case 'freeze_bush': {
          noise(c, 'bandpass', 1800, 900, 1.8, 0, 0.14, 0.09);
          tone(c, 440, 320, 0.03, 0.08, 'sine', 0.05);
          break;
        }
        case 'egg_grab': {
          tone(c, 440, 660, 0, 0.1, 'sine', 0.13);
          tone(c, 660, 990, 0.07, 0.18, 'triangle', 0.12);
          break;
        }
        case 'egg_crack': {
          const step = Math.max(0, Math.min(2, Number(o.step) || 0));
          const mult = 1 + step * 0.22;
          noise(c, 'highpass', 1600 * mult, 900 * mult, 2.0, 0, 0.08, 0.14);
          tone(c, 360 * mult, 520 * mult, 0.02, 0.12, 'triangle', 0.13);
          break;
        }
        case 'egg_hatch': {
          const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
          chord.forEach((f, i) => tone(c, f, f, i * 0.055, 0.45, 'triangle', 0.11));
          tone(c, 680, 1280, 0.22, 0.22, 'sine', 0.1);
          break;
        }
        case 'switch_dragon': {
          const f = ELEMENT_PITCH[o.element] || 440;
          tone(c, f * 0.78, f * 1.15, 0, 0.12, 'triangle', 0.13);
          break;
        }
        case 'baron_sneeze': {
          // Silly filtered-noise "a-CHOO!"
          tone(c, 340, 520, 0, 0.1, 'triangle', 0.08);
          noise(c, 'bandpass', 1900, 600, 1.0, 0.11, 0.26, 0.2);
          tone(c, 420, 160, 0.12, 0.18, 'sine', 0.09);
          break;
        }
        case 'timer_warn': {
          tone(c, 880, 880, 0, 0.28, 'sine', 0.09);
          tone(c, 1318.5, 1318.5, 0.14, 0.36, 'sine', 0.075);
          break;
        }
        case 'bedtime': {
          // Gentle 5-note music-box lullaby
          const lullaby = [659.25, 587.33, 523.25, 440, 523.25];
          lullaby.forEach((f, i) => tone(c, f, f, i * 0.22, 0.55, 'sine', 0.09));
          break;
        }
        case 'btn':
        default: {
          tone(c, 520, 660, 0, 0.065, 'triangle', 0.09);
          break;
        }
      }
    } catch (_) {
      // Never throw on Web Audio edge cases.
    }
  }

  global.DS_SOUND = {
    init,
    setMuted,
    isMuted,
    play,
  };
})(typeof window !== 'undefined' ? window : globalThis);
