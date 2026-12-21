let audioCtx = null;
let soundEnabled = true;

function getContext() {
  if (!soundEnabled || typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({ freq, endFreq = null, duration = 0.12, type = "sine", gain = 0.08, delay = 0 }) {
  const ctx = getContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    }

    vol.gain.setValueAtTime(0.0001, startTime);
    vol.gain.linearRampToValueAtTime(gain, startTime + 0.012);
    vol.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(vol);
    vol.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  } catch {
    // Ignore audio errors on restricted environments
  }
}

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
}

export function isSoundEnabled() {
  return soundEnabled;
}

export function playCorrect() {
  playTone({ freq: 587.33, endFreq: 880, duration: 0.11, type: "triangle", gain: 0.07 });
}

export function playHint() {
  playTone({ freq: 440, duration: 0.08, type: "sine", gain: 0.05 });
  playTone({ freq: 554.37, duration: 0.1, type: "sine", gain: 0.04, delay: 0.06 });
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    playTone({ freq, duration: 0.18, type: "triangle", gain: 0.08, delay: i * 0.08 });
  });
}

export function playTimeout() {
  playTone({ freq: 349.23, endFreq: 220, duration: 0.25, type: "sawtooth", gain: 0.04 });
  playTone({ freq: 246.94, endFreq: 164.81, duration: 0.35, type: "sawtooth", gain: 0.04, delay: 0.18 });
}
