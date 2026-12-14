// Zero-dependency Web Audio API alarm synthesizer for anti-cheating alerts.
// Works completely offline without external media assets.

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playCheatAlertSound(
  volumePercent: number,
  severity: 'notice' | 'warning' | 'critical' = 'warning',
): void {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(volumePercent) ? volumePercent : 80));
  if (clamped <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    // Scale gain gently so 100% is loud and clear without clipping
    const peakGain = (clamped / 100) * 0.45;
    masterGain.gain.setValueAtTime(peakGain, now);
    masterGain.connect(ctx.destination);

    const scheduleTone = (
      startOffset: number,
      duration: number,
      freqStart: number,
      freqEnd: number,
      wave: OscillatorType,
    ) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.linearRampToValueAtTime(freqEnd, now + startOffset + duration);
      }

      env.gain.setValueAtTime(0.001, now + startOffset);
      env.gain.exponentialRampToValueAtTime(1.0, now + startOffset + 0.02);
      env.gain.setValueAtTime(1.0, now + startOffset + Math.max(0.03, duration - 0.04));
      env.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

      osc.connect(env);
      env.connect(masterGain);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (severity === 'notice') {
      // Short subtle double-beep for blocked shortcut / right-click
      scheduleTone(0, 0.11, 740, 740, 'triangle');
      scheduleTone(0.14, 0.11, 620, 620, 'triangle');
    } else if (severity === 'warning') {
      // Clear urgent siren pulse for tab switch / fullscreen exit violation
      scheduleTone(0, 0.18, 920, 680, 'sawtooth');
      scheduleTone(0.22, 0.18, 920, 680, 'sawtooth');
      scheduleTone(0.44, 0.24, 980, 720, 'sawtooth');
    } else {
      // Critical alarm for 3rd violation force-submit disqualification
      scheduleTone(0, 0.22, 1040, 660, 'sawtooth');
      scheduleTone(0.26, 0.22, 1040, 660, 'sawtooth');
      scheduleTone(0.52, 0.22, 1040, 660, 'sawtooth');
      scheduleTone(0.78, 0.34, 880, 520, 'sawtooth');
    }
  } catch {
    // Ignore audio playback errors if browser restricts audio context
  }
}
