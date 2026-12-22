import type { MusicPerformance, MusicStyle } from '../types/sora';

export interface MusicPlaybackSnapshot {
  currentBeat: number;
  progress: number;
  sectionIndex: number;
  chordSymbol: string;
  chordRoman: string;
  activeNote?: string;
  activeLyricCue?: string;
}

export interface SynthOptions {
  bpm: number;
  transposeSemitones: number;
  melodyVolume: number; // 0..1
  backingVolume: number; // 0..1
  includeMelody: boolean;
  loop?: boolean;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function dynamicGain(dyn?: string): number {
  switch (dyn) {
    case 'pp':
      return 0.45;
    case 'p':
      return 0.65;
    case 'mp':
      return 0.8;
    case 'f':
      return 1.15;
    default:
      return 0.95;
  }
}

function scheduleWarmChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midis: number[],
  transpose: number,
  startSec: number,
  durSec: number,
  gainLevel: number,
  style: MusicStyle
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(
    style === 'jazz' || style === 'soul' ? 1400 : style === 'mbalax' || style === 'afrobeats' ? 2200 : 1750,
    startSec
  );
  filter.Q.value = 0.7;
  filter.connect(dest);

  const chordGain = ctx.createGain();
  const perNote = Math.min(0.16, (gainLevel * 0.24) / Math.max(1, midis.length));

  if (style === 'reggae') {
    // Skank on off-beats inside chord duration
    const hits = Math.max(1, Math.floor(durSec / 0.5));
    for (let h = 1; h < hits; h += 2) {
      const t = startSec + h * 0.5;
      chordGain.gain.setValueAtTime(0.0001, t);
      chordGain.gain.linearRampToValueAtTime(perNote * 1.4, t + 0.015);
      chordGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    }
  } else {
    chordGain.gain.setValueAtTime(0.0001, startSec);
    chordGain.gain.linearRampToValueAtTime(perNote, startSec + Math.min(0.12, durSec * 0.2));
    chordGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, perNote * 0.55), startSec + durSec * 0.75);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.08);
  }
  chordGain.connect(filter);

  for (const m of midis) {
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(midiToHz(m + transpose), startSec);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(midiToHz(m + transpose) * 2, startSec);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.18;

    osc1.connect(chordGain);
    osc2.connect(harmGain);
    harmGain.connect(chordGain);

    osc1.start(startSec);
    osc2.start(startSec);
    osc1.stop(startSec + durSec + 0.12);
    osc2.stop(startSec + durSec + 0.12);
  }
}

function scheduleBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  bassMidi: number,
  transpose: number,
  startSec: number,
  durSec: number,
  gainLevel: number
) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(midiToHz(bassMidi + transpose), startSec);

  const sub = ctx.createOscillator();
  sub.type = 'triangle';
  sub.frequency.setValueAtTime(midiToHz(bassMidi + transpose), startSec);

  const subMix = ctx.createGain();
  subMix.gain.value = 0.22;

  const env = ctx.createGain();
  const peak = gainLevel * 0.22;
  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(peak, startSec + 0.025);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.4), startSec + durSec * 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.05);

  osc.connect(env);
  sub.connect(subMix);
  subMix.connect(env);
  env.connect(dest);

  osc.start(startSec);
  sub.start(startSec);
  osc.stop(startSec + durSec + 0.08);
  sub.stop(startSec + durSec + 0.08);
}

function scheduleSoftPulse(
  ctx: BaseAudioContext,
  dest: AudioNode,
  startSec: number,
  beatSec: number,
  beats: number,
  gainLevel: number,
  style: MusicStyle
) {
  const stepCount = style === 'mbalax' || style === 'afrobeats' ? Math.round(beats * 2) : Math.round(beats);
  const stepSec = style === 'mbalax' || style === 'afrobeats' ? beatSec / 2 : beatSec;

  for (let i = 0; i < stepCount; i++) {
    const t = startSec + i * stepSec;
    const isDownbeat = i === 0;
    const isAfroAccent =
      style === 'afrobeats' && (i % 8 === 0 || i % 8 === 3 || i % 8 === 6);
    const isMbalaxAccent =
      style === 'mbalax' && (i % 6 === 0 || i % 6 === 2 || i % 6 === 5);

    if (isDownbeat || isAfroAccent || isMbalaxAccent) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isDownbeat ? 115 : 170, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);

      const amp = gainLevel * (isDownbeat ? 0.14 : 0.07);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(env);
      env.connect(dest);
      osc.start(t);
      osc.stop(t + 0.13);
    } else if (style !== 'classique' && style !== 'ballade' && style !== 'acoustique') {
      // Soft wooden rim / shaker click
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.025);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gainLevel * 0.025, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      osc.connect(env);
      env.connect(dest);
      osc.start(t);
      osc.stop(t + 0.045);
    }
  }
}

function scheduleVocalLeadNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  transpose: number,
  startSec: number,
  durSec: number,
  gainLevel: number,
  vibrato: boolean
) {
  const freq = midiToHz(midi + transpose);

  // Dual warm oscillators routed through soft vowel-like formant filters
  const oscMain = ctx.createOscillator();
  oscMain.type = 'sawtooth';
  oscMain.frequency.setValueAtTime(freq, startSec);

  const oscWarm = ctx.createOscillator();
  oscWarm.type = 'sine';
  oscWarm.frequency.setValueAtTime(freq, startSec);

  if (vibrato && durSec >= 0.38) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.4;
    lfoGain.gain.setValueAtTime(0, startSec);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.011, startSec + Math.min(0.28, durSec * 0.45));
    lfo.connect(lfoGain);
    lfoGain.connect(oscMain.frequency);
    lfoGain.connect(oscWarm.frequency);
    lfo.start(startSec);
    lfo.stop(startSec + durSec + 0.08);
  }

  // Two gentle vowel formant peaks ("ah/oo" velvet female tone)
  const formant1 = ctx.createBiquadFilter();
  formant1.type = 'bandpass';
  formant1.frequency.setValueAtTime(680, startSec);
  formant1.Q.value = 2.6;

  const formant2 = ctx.createBiquadFilter();
  formant2.type = 'bandpass';
  formant2.frequency.setValueAtTime(1180, startSec);
  formant2.Q.value = 3.2;

  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowpass';
  lowShelf.frequency.setValueAtTime(2800, startSec);

  const mainMix = ctx.createGain();
  mainMix.gain.value = 0.24;

  const warmMix = ctx.createGain();
  warmMix.gain.value = 0.42;

  const env = ctx.createGain();
  const peak = gainLevel * 0.34;
  const attack = Math.min(0.09, durSec * 0.22);
  const release = Math.min(0.16, durSec * 0.28);

  env.gain.setValueAtTime(0.0001, startSec);
  env.gain.linearRampToValueAtTime(peak, startSec + attack);
  env.gain.setValueAtTime(peak * 0.88, Math.max(startSec + attack, startSec + durSec - release));
  env.gain.exponentialRampToValueAtTime(0.0001, startSec + durSec + 0.05);

  oscMain.connect(mainMix);
  mainMix.connect(formant1);
  mainMix.connect(formant2);
  formant1.connect(env);
  formant2.connect(env);

  oscWarm.connect(warmMix);
  warmMix.connect(env);

  env.connect(lowShelf);
  lowShelf.connect(dest);

  oscMain.start(startSec);
  oscWarm.start(startSec);
  oscMain.stop(startSec + durSec + 0.08);
  oscWarm.stop(startSec + durSec + 0.08);
}

function schedulePerformanceOnContext(
  ctx: BaseAudioContext,
  performance: MusicPerformance,
  options: SynthOptions,
  startOffsetSec: number
): number {
  const bpm = Math.min(180, Math.max(52, options.bpm || performance.bpm));
  const beatSec = 60 / bpm;

  const master = ctx.createGain();
  master.gain.value = 0.92;

  // Soft delay echo for acoustic room warmth
  const delay = ctx.createDelay(0.6);
  delay.delayTime.value = Math.min(0.38, beatSec * 0.5);
  const feedback = ctx.createGain();
  feedback.gain.value = 0.22;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1800;
  const wet = ctx.createGain();
  wet.gain.value = 0.24;

  master.connect(ctx.destination);
  master.connect(delay);
  delay.connect(delayFilter);
  delayFilter.connect(feedback);
  feedback.connect(delay);
  delayFilter.connect(wet);
  wet.connect(ctx.destination);

  const backingBus = ctx.createGain();
  backingBus.gain.value = Math.max(0, Math.min(1, options.backingVolume));
  backingBus.connect(master);

  const melodyBus = ctx.createGain();
  melodyBus.gain.value = Math.max(0, Math.min(1, options.melodyVolume));
  melodyBus.connect(master);

  let cursorBeats = 0;

  for (const section of performance.sections) {
    const dGain = dynamicGain(section.dynamic);
    for (const chord of section.chords) {
      const startSec = startOffsetSec + cursorBeats * beatSec;
      const durSec = chord.durationBeats * beatSec;
      scheduleWarmChord(
        ctx,
        backingBus,
        chord.midis,
        options.transposeSemitones,
        startSec,
        durSec,
        dGain,
        performance.style
      );
      scheduleBass(
        ctx,
        backingBus,
        chord.bassMidi,
        options.transposeSemitones,
        startSec,
        durSec,
        dGain
      );
      scheduleSoftPulse(
        ctx,
        backingBus,
        startSec,
        beatSec,
        chord.durationBeats,
        dGain,
        performance.style
      );
      cursorBeats += chord.durationBeats;
    }

    if (options.includeMelody) {
      for (const n of section.melody) {
        const startSec = startOffsetSec + n.startBeat * beatSec;
        const durSec = Math.max(0.12, n.durationBeats * beatSec * 0.94);
        scheduleVocalLeadNote(
          ctx,
          melodyBus,
          n.midi,
          options.transposeSemitones,
          startSec,
          durSec,
          dynamicGain(n.dynamic ?? section.dynamic),
          Boolean(n.vibrato)
        );
      }
    }
  }

  return cursorBeats * beatSec;
}

export class SoraMusicPlayer {
  private ctx: AudioContext | null = null;
  private rafId: number | null = null;
  private stopped = true;
  private startCtxTime = 0;
  private durationSec = 0;

  stop() {
    this.stopped = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx) {
      const prev = this.ctx;
      this.ctx = null;
      void prev.close().catch(() => {});
    }
  }

  play(
    performance: MusicPerformance,
    options: SynthOptions,
    onProgress: (snap: MusicPlaybackSnapshot) => void,
    onEnded: () => void
  ) {
    this.stop();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      onEnded();
      return;
    }

    const ctx = new AudioCtx();
    this.ctx = ctx;
    this.stopped = false;
    const startOffset = ctx.currentTime + 0.08;
    this.startCtxTime = startOffset;
    this.durationSec = schedulePerformanceOnContext(
      ctx,
      performance,
      options,
      startOffset
    );

    const bpm = Math.min(180, Math.max(52, options.bpm || performance.bpm));
    const beatSec = 60 / bpm;

    const tick = () => {
      if (this.stopped || !this.ctx) return;
      const elapsed = Math.max(0, this.ctx.currentTime - this.startCtxTime);
      const currentBeat = elapsed / beatSec;
      const progress = Math.min(1, this.durationSec > 0 ? elapsed / this.durationSec : 1);

      let beatSum = 0;
      let sectionIndex = 0;
      let chordSymbol = performance.sections[0]?.chords[0]?.symbol ?? '';
      let chordRoman = performance.sections[0]?.chords[0]?.roman ?? '';
      let activeNote: string | undefined;
      let activeLyricCue: string | undefined;

      outer: for (let si = 0; si < performance.sections.length; si++) {
        const sec = performance.sections[si];
        for (const ch of sec.chords) {
          if (currentBeat >= beatSum && currentBeat < beatSum + ch.durationBeats) {
            sectionIndex = si;
            chordSymbol = ch.symbol;
            chordRoman = ch.roman;
            break outer;
          }
          beatSum += ch.durationBeats;
        }
      }

      const activeSec = performance.sections[sectionIndex];
      if (activeSec) {
        for (const n of activeSec.melody) {
          if (currentBeat >= n.startBeat && currentBeat < n.startBeat + n.durationBeats) {
            activeNote = n.note;
            activeLyricCue = n.lyricCue;
            break;
          }
        }
      }

      onProgress({
        currentBeat,
        progress,
        sectionIndex,
        chordSymbol,
        chordRoman,
        activeNote,
        activeLyricCue,
      });

      if (elapsed >= this.durationSec + 0.25) {
        if (options.loop && !this.stopped) {
          this.play(performance, options, onProgress, onEnded);
          return;
        }
        this.stop();
        onEnded();
        return;
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }
}

function encodeWavFromBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderPerformanceToWav(
  performance: MusicPerformance,
  options: SynthOptions
): Promise<Blob> {
  const bpm = Math.min(180, Math.max(52, options.bpm || performance.bpm));
  const totalSec = (performance.totalBeats / bpm) * 60 + 1.2;
  const sampleRate = 44100;
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);
  schedulePerformanceOnContext(offline, performance, options, 0.05);
  const rendered = await offline.startRendering();
  return encodeWavFromBuffer(rendered);
}
