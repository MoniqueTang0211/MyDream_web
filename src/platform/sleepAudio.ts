/**
 * 助眠音频引擎：用 Web Audio 实时合成环境声，不加载任何音频文件。
 * 能力缺失、上下文被拒绝或节点创建失败时一律静默返回失败，不抛错、不阻塞渲染。
 */

type AudioContextCtor = new (options?: AudioContextOptions) => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return scope.AudioContext || scope.webkitAudioContext || null;
}

let supportedCache: boolean | null = null;

/** 特性检测：是否存在 Web Audio 实现 */
export function isSleepAudioSupported(): boolean {
  if (supportedCache === null) supportedCache = Boolean(getAudioContextCtor());
  return supportedCache;
}

/** 主音量上限，避免开满时削波 */
const MASTER_LEVEL = 0.9;
/** 噪音素材循环长度（秒），越长循环痕迹越弱 */
const NOISE_SECONDS = 6;

let context: AudioContext | null = null;
let masterGain: GainNode | null = null;
let voiceGain: GainNode | null = null;
let voiceCleanup: (() => void) | null = null;

const noiseCache = new Map<string, AudioBuffer>();

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.6;
  return Math.min(1, Math.max(0, value));
}

function ensureContext(): AudioContext | null {
  if (context) return context;

  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;

  try {
    context = new Ctor();
    masterGain = context.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(context.destination);
  } catch {
    context = null;
    masterGain = null;
  }

  return context;
}

function buildNoise(target: AudioContext, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const key = `${kind}:${target.sampleRate}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;

  const length = Math.floor(target.sampleRate * NOISE_SECONDS);
  const buffer = target.createBuffer(1, length, target.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'white') {
    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }
  } else if (kind === 'pink') {
    // Paul Kellet 的粉噪音近似滤波器
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[index] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else {
    // 棕噪音：白噪音积分，低频更厚
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[index] = last * 3.5;
    }
  }

  noiseCache.set(key, buffer);
  return buffer;
}

type NoiseKind = 'white' | 'pink' | 'brown';

/**
 * 按音色 id 搭一张合成图，返回清理函数。
 * 图内所有节点都直连 out，音色差异只体现在滤镜、调制与随机事件上。
 */
function buildVoice(target: AudioContext, out: GainNode, id: string): (() => void) | null {
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const timers: number[] = [];

  const noise = (kind: NoiseKind) => {
    const source = target.createBufferSource();
    source.buffer = buildNoise(target, kind);
    source.loop = true;
    source.start();
    sources.push(source);
    nodes.push(source);
    return source;
  };

  const gain = (value: number) => {
    const node = target.createGain();
    node.gain.value = value;
    nodes.push(node);
    return node;
  };

  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
    const node = target.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    nodes.push(node);
    return node;
  };

  /** 低频振荡器：给某个 AudioParam 叠一层缓慢摆动 */
  const modulate = (frequency: number, param: AudioParam, depth: number) => {
    const osc = target.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const amp = target.createGain();
    amp.gain.value = depth;
    osc.connect(amp);
    amp.connect(param);
    osc.start();
    sources.push(osc);
    nodes.push(amp);
    return osc;
  };

  /** 按随机间隔重复执行，stop 时统一清掉 */
  const repeat = (minMs: number, maxMs: number, run: () => void) => {
    const schedule = () => {
      const delay = minMs + Math.random() * Math.max(1, maxMs - minMs);
      timers.push(
        window.setTimeout(() => {
          run();
          schedule();
        }, delay),
      );
    };
    schedule();
  };

  /** 一声短促的鸣叫，用于鸟与虫 */
  const chirp = (
    startFreq: number,
    endFreq: number,
    duration: number,
    level: number,
    offset = 0,
  ) => {
    const now = target.currentTime + offset;
    const osc = target.createOscillator();
    osc.type = 'sine';
    const env = target.createGain();
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.linearRampToValueAtTime(endFreq, now + duration);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(level, now + duration * 0.3);
    env.gain.linearRampToValueAtTime(0, now + duration);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.05);
    nodes.push(osc, env);
  };

  /** 一小段爆响，用于柴火 */
  const crackle = (level: number) => {
    const now = target.currentTime;
    const duration = 0.03 + Math.random() * 0.05;
    const source = target.createBufferSource();
    source.buffer = buildNoise(target, 'white');
    const highpass = filter('highpass', 1400 + Math.random() * 1600, 0.9);
    const env = gain(0);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(level, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(highpass);
    highpass.connect(env);
    env.connect(out);
    source.start(now, Math.random() * NOISE_SECONDS, duration + 0.04);
    nodes.push(source);
  };

  switch (id) {
    case 'white': {
      const shape = gain(0.3);
      noise('white').connect(filter('lowpass', 7000, 0.5)).connect(shape).connect(out);
      break;
    }
    case 'pink': {
      const shape = gain(0.42);
      noise('pink').connect(filter('lowpass', 6000, 0.5)).connect(shape).connect(out);
      break;
    }
    case 'brown': {
      const shape = gain(0.85);
      noise('brown').connect(filter('lowpass', 420, 0.6)).connect(shape).connect(out);
      break;
    }
    case 'rain': {
      const shape = gain(0.4);
      const body = noise('white')
        .connect(filter('highpass', 900, 0.6))
        .connect(filter('lowpass', 7500, 0.5));
      body.connect(shape).connect(out);
      modulate(0.17, shape.gain, 0.1);
      break;
    }
    case 'thunder': {
      const rumble = gain(0.55);
      noise('brown').connect(filter('lowpass', 180, 0.8)).connect(rumble).connect(out);
      noise('white').connect(filter('lowpass', 1100, 0.5)).connect(gain(0.05)).connect(out);
      repeat(9000, 22000, () => {
        const now = target.currentTime;
        rumble.gain.cancelScheduledValues(now);
        rumble.gain.setValueAtTime(0.55, now);
        rumble.gain.linearRampToValueAtTime(1, now + 1.2);
        rumble.gain.linearRampToValueAtTime(0.55, now + 4.6);
      });
      break;
    }
    case 'waves': {
      const swell = gain(0.5);
      noise('brown').connect(filter('lowpass', 620, 0.6)).connect(swell).connect(out);
      modulate(0.08, swell.gain, 0.42);

      const foam = gain(0.22);
      noise('white').connect(filter('highpass', 1800, 0.6)).connect(foam).connect(out);
      modulate(0.055, foam.gain, 0.2);
      break;
    }
    case 'rainforest': {
      const bed = gain(0.34);
      noise('pink')
        .connect(filter('bandpass', 1800, 0.7))
        .connect(filter('lowpass', 6000, 0.5))
        .connect(bed)
        .connect(out);

      repeat(2400, 7000, () => {
        const calls = 2 + Math.floor(Math.random() * 3);
        for (let index = 0; index < calls; index += 1) {
          const start = 1600 + Math.random() * 1400;
          chirp(start, start + 500 + Math.random() * 700, 0.08 + Math.random() * 0.06, 0.05, index * 0.12);
        }
      });
      break;
    }
    case 'stream': {
      const rush = gain(0.34);
      noise('white')
        .connect(filter('bandpass', 2600, 0.6))
        .connect(rush)
        .connect(out);
      modulate(4.6, rush.gain, 0.06);

      const low = gain(0.16);
      noise('white').connect(filter('lowpass', 1100, 0.5)).connect(low).connect(out);
      break;
    }
    case 'fire': {
      const bed = gain(0.5);
      noise('brown').connect(filter('lowpass', 300, 0.7)).connect(bed).connect(out);
      repeat(140, 520, () => crackle(0.1 + Math.random() * 0.16));
      break;
    }
    case 'night': {
      const bed = gain(0.26);
      noise('pink').connect(filter('lowpass', 760, 0.6)).connect(bed).connect(out);

      repeat(620, 1500, () => {
        const pulses = 2 + Math.floor(Math.random() * 3);
        for (let index = 0; index < pulses; index += 1) {
          chirp(4100 + Math.random() * 380, 4400 + Math.random() * 420, 0.035, 0.032, index * 0.09);
        }
      });
      break;
    }
    default:
      return null;
  }

  return () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // 已停止的源，忽略
      }
    });
    nodes.forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // 已断开的节点，忽略
      }
    });
  };
}

/** 开始播放指定音色；返回是否成功启动 */
export function startSleepSound(id: string, volume: number): boolean {
  const target = ensureContext();
  if (!target || !masterGain) return false;

  try {
    if (target.state === 'suspended') {
      void target.resume();
    }

    stopSleepSound();

    const shape = target.createGain();
    shape.gain.value = 0;
    const cleanup = buildVoice(target, shape, id);
    if (!cleanup) {
      shape.disconnect();
      return false;
    }

    shape.connect(masterGain);
    shape.gain.setTargetAtTime(clampVolume(volume) * MASTER_LEVEL, target.currentTime, 0.35);

    voiceGain = shape;
    voiceCleanup = cleanup;
    return true;
  } catch {
    return false;
  }
}

/** 立即淡出并停止 */
export function stopSleepSound(): void {
  const target = context;
  const shape = voiceGain;
  const cleanup = voiceCleanup;

  voiceGain = null;
  voiceCleanup = null;

  if (!target || !cleanup) return;

  try {
    if (shape) shape.gain.setTargetAtTime(0, target.currentTime, 0.12);
  } catch {
    // 参数不可写时直接清理
  }

  window.setTimeout(() => {
    try {
      cleanup();
    } catch {
      // 清理失败不影响页面
    }
    try {
      shape?.disconnect();
    } catch {
      // 已断开，忽略
    }
  }, 420);
}

/** 按秒数线性淡出后停止，用于睡眠定时 */
export function fadeOutSleepSound(seconds: number): void {
  const target = context;
  const shape = voiceGain;
  const cleanup = voiceCleanup;

  voiceGain = null;
  voiceCleanup = null;

  if (!target || !shape || !cleanup) return;

  const duration = Math.max(0.5, seconds);

  try {
    shape.gain.cancelScheduledValues(target.currentTime);
    shape.gain.setValueAtTime(shape.gain.value, target.currentTime);
    shape.gain.linearRampToValueAtTime(0, target.currentTime + duration);
  } catch {
    // 参数不可写时直接清理
  }

  window.setTimeout(
    () => {
      try {
        cleanup();
      } catch {
        // 清理失败不影响页面
      }
      try {
        shape.disconnect();
      } catch {
        // 已断开，忽略
      }
    },
    duration * 1000 + 250,
  );
}

/** 调节当前音色音量；没有在播放时静默忽略 */
export function setSleepVolume(volume: number): void {
  if (!context || !voiceGain) return;

  try {
    voiceGain.gain.setTargetAtTime(
      clampVolume(volume) * MASTER_LEVEL,
      context.currentTime,
      0.08,
    );
  } catch {
    // 参数不可写时忽略
  }
}
