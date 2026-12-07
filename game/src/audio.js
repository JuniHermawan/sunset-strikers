// Every sound in the game is synthesised with WebAudio — no audio files.
// The context is created lazily on the first user gesture (browsers block
// audio before one), and every call is guarded so a missing AudioContext
// never breaks the game. Screenshot scenes never call these.

function makeContext() {
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    return new Ctor();
  } catch {
    return null;
  }
}

export function createSoundBank() {
  let ctx = null;
  let master = null;
  let unlocked = false;

  function ensure() {
    if (!ctx) {
      ctx = makeContext();
      if (!ctx) return false;
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return true;
  }

  /** Call from any user gesture so later sounds are allowed to play. */
  function unlock() {
    if (unlocked) return;
    unlocked = ensure();
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ensure()) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch {
      // Sound is garnish; never let it break play.
    }
  }

  function noise(seconds, volume, filterFreq, filterType) {
    if (!ensure()) return;
    try {
      const t0 = ctx.currentTime;
      const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      filter.frequency.value = filterFreq || 1200;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(t0);
      source.stop(t0 + seconds + 0.02);
    } catch {
      // Sound is garnish; never let it break play.
    }
  }

  return {
    unlock,
    /** A short boot thump when the ball is kicked. */
    kick(power) {
      tone(150, 0.09, 'sine', 0.5 * (power ?? 1), 55);
      noise(0.05, 0.18 * (power ?? 1), 900, 'lowpass');
    },
    /** The referee's whistle: one blast, or three at full time. */
    whistle(blasts) {
      if (!ensure()) return;
      const count = blasts ?? 1;
      for (let i = 0; i < count; i += 1) {
        const delay = i * 0.28;
        window.setTimeout(() => tone(2350, 0.22, 'square', 0.12), delay * 1000);
      }
    },
    /** The crowd roaring after a goal: a rising wash of noise. */
    cheer() {
      noise(1.6, 0.5, 900, 'bandpass');
      noise(1.1, 0.35, 2400, 'highpass');
      tone(523, 0.5, 'triangle', 0.08);
      tone(659, 0.5, 'triangle', 0.08);
    },
    /** A soft groan when the away side scores. */
    groan() {
      noise(0.9, 0.28, 500, 'lowpass');
    },
    /** A click for menus and kickoff. */
    click() {
      tone(880, 0.06, 'triangle', 0.15);
    },
  };
}
