/**
 * Sound effects (Web Audio, synthesized: no audio files). Placeholder voices, one per attack, Op
 * and big moment, plus a raid tension layer and Home's quiet hum. Calls are always safe: before the
 * first user gesture, while muted, or without Web Audio they do nothing.
 *
 * The AudioContext is only created (or resumed) from a pointerdown/keydown, as browsers require.
 * Mute is remembered in localStorage (`pw.mute.v1`).
 */
import { RateGate } from './fxParticles';

export type SfxName =
  | 'ping' | 'syn' | 'amp' | 'http' | 'slowloris' | 'frag'
  | 'portscan' | 'dnsamp' | 'lsa'
  | 'gateBreak' | 'cableCut' | 'powerDown' | 'star' | 'collect' | 'fanfare' | 'tick' | 'deny';

export const MUTE_KEY = 'pw.mute.v1';
const MASTER = 0.25;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};
/** Read the saved mute flag (false when unset or storage is unavailable). */
export function readMute(store: Store | null = defaultStore()): boolean {
  try {
    return store?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}
/** Save the mute flag; storage errors are ignored. */
export function writeMute(m: boolean, store: Store | null = defaultStore()): void {
  try {
    store?.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* private mode / blocked storage: mute just isn't remembered */
  }
}

/** Minimum gap between two plays of one sound (ms). Ping ticks: at most ~12 a second. */
export const SFX_MIN_GAP: Record<SfxName, number> = {
  ping: 83, syn: 90, amp: 250, http: 70, slowloris: 600, frag: 120,
  portscan: 200, dnsamp: 200, lsa: 200,
  gateBreak: 150, cableCut: 150, powerDown: 110, star: 150, collect: 120, fanfare: 400, tick: 60, deny: 200,
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const gate = new RateGate();
const listeners = new Set<() => void>();

// Persistent layers.
let tensionLevel = 0;
let tensionNodes: { gain: GainNode; filter: BiquadFilterNode } | null = null;
let ambienceOn = false;
let ambienceGain: GainNode | null = null;

function audioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** First user gesture: create/resume the context (browsers block audio before one). */
function unlock() {
  const Ctor = audioCtor();
  if (!Ctor) return;
  try {
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = sfx.muted ? 0 : MASTER;
      master.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 1);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        d[i] = seed / 2147483648 - 1;
      }
      // Re-apply layers requested before the gesture.
      applyTension();
      applyAmbience();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

const live = () => (ctx && master && ctx.state === 'running' ? ctx : null);

// ------------------------------------------------------------ voices

interface ToneOpts {
  type?: OscillatorType;
  to?: number; // glide target frequency
  attack?: number; // s
  q?: number;
  filter?: number; // lowpass cutoff Hz
}
function tone(c: AudioContext, out: AudioNode, t0: number, freq: number, dur: number, gain: number, o: ToneOpts = {}) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + dur);
  const a = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node: AudioNode = osc;
  if (o.filter) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.filter;
    f.Q.value = o.q ?? 0.7;
    osc.connect(f);
    node = f;
  }
  node.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}
function noise(c: AudioContext, out: AudioNode, t0: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1, freqTo?: number) {
  if (!noiseBuf) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}
function echo(c: AudioContext, out: AudioNode, time = 0.18, fb = 0.35): AudioNode {
  const d = c.createDelay(1);
  d.delayTime.value = time;
  const g = c.createGain();
  g.gain.value = fb;
  const input = c.createGain();
  input.connect(out);
  input.connect(d);
  d.connect(g).connect(d);
  g.connect(out);
  return input;
}

function voice(c: AudioContext, out: AudioNode, name: SfxName, t: number, k: number) {
  switch (name) {
    case 'ping': // soft rapid ticks + hiss
      noise(c, out, t, 0.05, 0.12 * k, 'highpass', 5000, 0.7);
      tone(c, out, t, 2400, 0.03, 0.05 * k, { type: 'triangle' });
      break;
    case 'syn': // sharp thud
      tone(c, out, t, 150, 0.16, 0.5 * k, { to: 55, type: 'sine' });
      noise(c, out, t, 0.04, 0.2 * k, 'bandpass', 1800, 2);
      break;
    case 'amp': // low rising hum then crackle
      tone(c, out, t, 70, 0.5, 0.22 * k, { to: 160, type: 'sawtooth', attack: 0.15, filter: 600 });
      for (let i = 0; i < 4; i++) noise(c, out, t + 0.42 + i * 0.05, 0.03, 0.15 * k, 'highpass', 3000);
      break;
    case 'http': // quick clicks
      for (let i = 0; i < 3; i++) tone(c, out, t + i * 0.035, 1500 + i * 200, 0.02, 0.09 * k, { type: 'square', filter: 3500 });
      break;
    case 'slowloris': // slow drone
      tone(c, out, t, 92, 1.1, 0.12 * k, { type: 'triangle', attack: 0.35, to: 88 });
      tone(c, out, t, 138, 1.1, 0.05 * k, { type: 'sine', attack: 0.4 });
      break;
    case 'frag': // glassy scatter
      for (let i = 0; i < 5; i++) tone(c, out, t + i * 0.025, 2600 + ((i * 733) % 1900), 0.09, 0.05 * k, { type: 'sine' });
      break;
    case 'portscan': // sonar blip
      tone(c, echo(c, out, 0.22, 0.3), t, 1320, 0.25, 0.18 * k, { type: 'sine', attack: 0.005 });
      break;
    case 'dnsamp': { // boom with echo
      const e = echo(c, out, 0.16, 0.4);
      tone(c, e, t, 90, 0.6, 0.55 * k, { to: 38, type: 'sine' });
      noise(c, e, t, 0.35, 0.25 * k, 'lowpass', 900, 0.8, 200);
      break;
    }
    case 'lsa': // glitchy chirp
      for (let i = 0; i < 4; i++) tone(c, out, t + i * 0.04, [880, 1660, 620, 1240][i], 0.035, 0.09 * k, { type: 'square', filter: 4000 });
      break;
    case 'gateBreak': // crunch
      noise(c, out, t, 0.28, 0.45 * k, 'lowpass', 2400, 0.9, 300);
      tone(c, out, t, 110, 0.25, 0.4 * k, { to: 40, type: 'sawtooth', filter: 900 });
      break;
    case 'cableCut': // snap
      noise(c, out, t, 0.06, 0.45 * k, 'highpass', 2500, 0.8);
      tone(c, out, t, 900, 0.12, 0.18 * k, { to: 120, type: 'triangle' });
      break;
    case 'powerDown': // descending power-down tone
      tone(c, out, t, 520, 0.45, 0.16 * k, { to: 70, type: 'triangle', filter: 2000 });
      break;
    case 'star': // bright chime
      tone(c, out, t, 1568, 0.6, 0.2 * k, { type: 'sine' });
      tone(c, out, t + 0.06, 2093, 0.6, 0.14 * k, { type: 'sine' });
      tone(c, out, t, 3136, 0.3, 0.05 * k, { type: 'sine' });
      break;
    case 'collect': // coin chime
      tone(c, out, t, 988, 0.12, 0.16 * k, { type: 'square', filter: 3000 });
      tone(c, out, t + 0.08, 1319, 0.35, 0.16 * k, { type: 'square', filter: 3000 });
      break;
    case 'fanfare': // short rising arpeggio
      [523, 659, 784, 1047].forEach((f, i) => tone(c, out, t + i * 0.09, f, 0.35, 0.16 * k, { type: 'triangle' }));
      break;
    case 'tick':
      tone(c, out, t, 1800, 0.02, 0.06 * k, { type: 'square', filter: 4000 });
      break;
    case 'deny':
      tone(c, out, t, 220, 0.14, 0.18 * k, { type: 'square', filter: 1200 });
      tone(c, out, t + 0.1, 165, 0.16, 0.18 * k, { type: 'square', filter: 1200 });
      break;
  }
}

// ------------------------------------------------------------ layers

function applyTension() {
  const c = live() ?? ctx;
  if (!c || !master) return;
  if (!tensionNodes && tensionLevel > 0) {
    const gain = c.createGain();
    gain.gain.value = 0;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    filter.Q.value = 2;
    for (const [f, type] of [[55, 'sawtooth'], [55.6, 'sawtooth'], [82.5, 'triangle']] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(filter);
      o.start();
    }
    // A slow pulse on the level, like a heartbeat under the raid.
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = 0.9;
    lfoGain.gain.value = 60;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    filter.connect(gain).connect(master);
    tensionNodes = { gain, filter };
  }
  if (tensionNodes) {
    const now = c.currentTime;
    tensionNodes.gain.gain.setTargetAtTime(tensionLevel * 0.1, now, 0.4);
    tensionNodes.filter.frequency.setTargetAtTime(180 + tensionLevel * 900, now, 0.5);
  }
}

function applyAmbience() {
  const c = ctx;
  if (!c || !master) return;
  if (!ambienceGain && ambienceOn) {
    ambienceGain = c.createGain();
    ambienceGain.gain.value = 0;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    for (const [hz, type] of [[60, 'sine'], [120, 'sine'], [180.4, 'triangle']] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz;
      o.connect(f);
      o.start();
    }
    f.connect(ambienceGain).connect(master);
  }
  ambienceGain?.gain.setTargetAtTime(ambienceOn ? 0.05 : 0, c.currentTime, 0.6);
}

// ------------------------------------------------------------ API

export const sfx = {
  muted: readMute(),
  play(name: SfxName, opts: { gain?: number; delayMs?: number } = {}): void {
    if (sfx.muted) return;
    const c = live();
    if (!c || !master) return;
    if (!gate.allow(name, performance.now() + (opts.delayMs ?? 0), SFX_MIN_GAP[name])) return;
    try {
      voice(c, master, name, c.currentTime + 0.005 + (opts.delayMs ?? 0) / 1000, opts.gain ?? 1);
    } catch {
      /* a voice failed to build: skip it */
    }
  },
  setMuted(m: boolean): void {
    sfx.muted = m;
    writeMute(m);
    if (ctx && master) master.gain.setTargetAtTime(m ? 0 : MASTER, ctx.currentTime, 0.03);
    for (const l of listeners) l();
  },
  toggle(): void {
    sfx.setMuted(!sfx.muted);
  },
  /** React subscription for the mute toggle (useSyncExternalStore). */
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Raid tension layer, 0 (silent) to 1 (full). Cheap to call every frame. */
  tension(level: number): void {
    const v = Math.max(0, Math.min(1, level));
    if (Math.abs(v - tensionLevel) < 0.01 && !(v === 0 && tensionLevel !== 0)) return;
    tensionLevel = v;
    if (ctx) applyTension();
  },
  /** Home's quiet ambient hum. Cheap to call every frame. */
  ambience(on: boolean): void {
    if (on === ambienceOn) return;
    ambienceOn = on;
    if (ctx) applyAmbience();
  },
};
