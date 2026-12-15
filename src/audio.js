// Synthesized Web Audio API coastal soundscape (ocean surf wash + breeze + distant seagulls)
export function createCoastalAudio() {
  let ctx = null;
  let masterGain = null;
  let isPlaying = false;
  let gullInterval = null;

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // 2-second pink/brown noise buffer for ocean surf
    const sampleRate = ctx.sampleRate;
    const bufferLen = sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferLen, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 3.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    // Low-pass filter modulated by LFO to mimic waves washing in & receding
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 420;
    surfFilter.Q.value = 0.7;

    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.45;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14; // ~7-second wave cycle

    const lfoFilterGain = ctx.createGain();
    lfoFilterGain.gain.value = 320;
    lfo.connect(lfoFilterGain);
    lfoFilterGain.connect(surfFilter.frequency);

    const lfoAmpGain = ctx.createGain();
    lfoAmpGain.gain.value = 0.28;
    lfo.connect(lfoAmpGain);
    lfoAmpGain.connect(surfGain.gain);

    noise.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(masterGain);

    noise.start();
    lfo.start();
  }

  function playSeagullCall() {
    if (!ctx || !isPlaying) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = 1350 + Math.random() * 350;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(base * 0.78, now + 0.36);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  function toggle() {
    init();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    isPlaying = !isPlaying;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(isPlaying ? 0.55 : 0.0, now, 0.25);

    if (isPlaying && !gullInterval) {
      gullInterval = setInterval(() => {
        if (Math.random() < 0.55) playSeagullCall();
      }, 4500);
    } else if (!isPlaying && gullInterval) {
      clearInterval(gullInterval);
      gullInterval = null;
    }

    return isPlaying;
  }

  return {
    toggle,
    isPlaying: () => isPlaying,
  };
}
