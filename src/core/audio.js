/**
 * WebAudio 合成短音效，无任何音频文件。
 * AudioContext 在首次用户手势后懒初始化；静音开关即时生效。
 */
const MASTER_VOLUME = 0.5;

export function createAudio() {
  let ctx = null;
  let master = null;
  let enabled = true;
  let failed = false;

  function ensureContext() {
    if (ctx || failed) return ctx;
    const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtor) {
      failed = true;
      return null;
    }
    try {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = enabled ? MASTER_VOLUME : 0;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      master = null;
      failed = true;
    }
    return ctx;
  }

  function resume() {
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        const promise = ctx.resume();
        if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      }
    } catch {
      /* 忽略音频恢复失败 */
    }
  }

  function tone(startOffset, duration, frequency, options = {}) {
    if (!ctx || !master) return;
    const { type = 'sine', gain = 0.18, endFrequency = null } = options;
    try {
      const start = ctx.currentTime + 0.005 + startOffset;
      const osc = ctx.createOscillator();
      const envelope = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      if (endFrequency) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
      }
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(envelope);
      envelope.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.03);
      osc.onended = () => {
        try {
          osc.disconnect();
          envelope.disconnect();
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* 忽略单次音效失败 */
    }
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (master && ctx) {
      try {
        master.gain.setTargetAtTime(enabled ? MASTER_VOLUME : 0, ctx.currentTime, 0.01);
      } catch {
        master.gain.value = enabled ? MASTER_VOLUME : 0;
      }
    }
  }

  function play(name) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c) return;
    resume();

    switch (name) {
      case 'click':
        tone(0, 0.06, 520, { gain: 0.14 });
        break;
      case 'step':
        tone(0, 0.045, 190, { type: 'triangle', gain: 0.075 });
        break;
      case 'wrongStep':
        tone(0, 0.09, 180, { type: 'square', gain: 0.055, endFrequency: 130 });
        break;
      case 'count':
        tone(0, 0.12, 440, { gain: 0.2 });
        break;
      case 'go':
        tone(0, 0.12, 660, { gain: 0.22 });
        tone(0.11, 0.22, 880, { gain: 0.24 });
        break;
      case 'finish':
        tone(0, 0.12, 660, { gain: 0.2 });
        tone(0.1, 0.12, 880, { gain: 0.22 });
        tone(0.2, 0.3, 1100, { gain: 0.24 });
        break;
      case 'raise':
        tone(0, 0.07, 720, { gain: 0.13 });
        tone(0.06, 0.1, 940, { gain: 0.14 });
        break;
      case 'correct':
        tone(0, 0.1, 660, { gain: 0.2 });
        tone(0.09, 0.2, 990, { gain: 0.22 });
        break;
      case 'wrong':
        tone(0, 0.16, 260, { type: 'triangle', gain: 0.2, endFrequency: 160 });
        tone(0.13, 0.16, 200, { type: 'triangle', gain: 0.14, endFrequency: 130 });
        break;
      case 'plant':
        tone(0, 0.08, 330, { type: 'triangle', gain: 0.16, endFrequency: 520 });
        tone(0.06, 0.1, 660, { gain: 0.12 });
        break;
      case 'water':
        tone(0, 0.09, 520, { gain: 0.12, endFrequency: 760 });
        tone(0.08, 0.12, 780, { gain: 0.1, endFrequency: 980 });
        break;
      case 'bloom':
        tone(0, 0.11, 523, { gain: 0.18 });
        tone(0.09, 0.11, 659, { gain: 0.18 });
        tone(0.18, 0.11, 784, { gain: 0.18 });
        tone(0.27, 0.24, 1046, { gain: 0.2 });
        break;
      case 'coin':
        tone(0, 0.07, 988, { gain: 0.16 });
        tone(0.06, 0.14, 1318, { gain: 0.16 });
        break;
      case 'star':
        tone(0, 0.09, 880, { gain: 0.16 });
        tone(0.07, 0.16, 1174, { gain: 0.16 });
        break;
      case 'unlock':
        tone(0, 0.08, 587, { gain: 0.16 });
        tone(0.07, 0.08, 784, { gain: 0.16 });
        tone(0.14, 0.18, 1046, { gain: 0.18 });
        break;
      case 'pop':
        tone(0, 0.07, 440, { gain: 0.14, endFrequency: 700 });
        break;
      default:
        break;
    }
  }

  function unlock() {
    if (!enabled) return;
    ensureContext();
    resume();
  }

  return {
    play,
    unlock,
    setEnabled,
    get enabled() {
      return enabled;
    }
  };
}
