export function playSirenAlarm() {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, ctx.currentTime);

    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      osc.frequency.exponentialRampToValueAtTime(880, now + i * 0.35 + 0.18);
      osc.frequency.exponentialRampToValueAtTime(440, now + i * 0.35 + 0.35);
    }

    gain.gain.setValueAtTime(0.35, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 2.2);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 2.3);
  } catch (e) {
    console.warn('Siren audio play failed:', e);
  }
}
