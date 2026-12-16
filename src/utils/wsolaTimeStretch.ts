/**
 * Lightweight real-time WSOLA (Waveform Similarity Overlap-Add) time-stretcher
 * for 24 kHz mono PCM speech streams.
 *
 * Slows down speaking tempo (e.g. 0.88x = 12% slower) while preserving 100% of
 * the original human voice pitch and timbre with zero metallic artifacts.
 */
export class StreamingWsolaTimeStretcher {
  private readonly tempo: number;
  private readonly winLen: number;
  private readonly ovLen: number;
  private readonly hs: number;
  private readonly ha: number;
  private readonly maxDelta: number;
  private readonly fadeIn: Float32Array;
  private readonly fadeOut: Float32Array;

  private buf: Float32Array = new Float32Array(0);
  private bufLen = 0;
  private overlapTail: Float32Array | null = null;
  private nominalPos = 0;

  constructor(tempo = 0.88, sampleRate = 24000) {
    this.tempo = Math.max(0.75, Math.min(1.0, tempo));
    // 32 ms window, 12 ms overlap, +/- 5 ms pitch-period search tolerance
    this.winLen = Math.round(sampleRate * 0.032);
    this.ovLen = Math.round(sampleRate * 0.012);
    this.hs = this.winLen - this.ovLen;
    this.ha = Math.max(1, Math.round(this.hs * this.tempo));
    this.maxDelta = Math.round(sampleRate * 0.005);

    this.fadeIn = new Float32Array(this.ovLen);
    this.fadeOut = new Float32Array(this.ovLen);
    for (let i = 0; i < this.ovLen; i++) {
      const w = 0.5 * (1 - Math.cos((Math.PI * i) / this.ovLen));
      this.fadeIn[i] = w;
      this.fadeOut[i] = 1 - w;
    }
  }

  public reset(): void {
    this.buf = new Float32Array(0);
    this.bufLen = 0;
    this.overlapTail = null;
    this.nominalPos = 0;
  }

  private appendInput(chunk: Float32Array): void {
    if (chunk.length === 0) return;
    const needed = this.bufLen + chunk.length;
    if (this.buf.length < needed) {
      const nextCap = Math.max(needed, this.buf.length * 2, 8192);
      const nextBuf = new Float32Array(nextCap);
      if (this.bufLen > 0) {
        nextBuf.set(this.buf.subarray(0, this.bufLen), 0);
      }
      this.buf = nextBuf;
    }
    this.buf.set(chunk, this.bufLen);
    this.bufLen = needed;
  }

  private compactIfNeeded(): void {
    const safeKeepFrom = Math.max(0, this.nominalPos - this.maxDelta);
    if (safeKeepFrom > 4096) {
      this.buf.copyWithin(0, safeKeepFrom, this.bufLen);
      this.bufLen -= safeKeepFrom;
      this.nominalPos -= safeKeepFrom;
    }
  }

  private scoreOffset(pos: number, tail: Float32Array): number {
    const buf = this.buf;
    let dot = 0;
    let energy = 1e-8;
    // Stride 2 for fast, accurate pitch-phase correlation on speech
    for (let i = 0; i < this.ovLen; i += 2) {
      const s = buf[pos + i];
      dot += s * tail[i];
      energy += s * s;
    }
    return dot / Math.sqrt(energy);
  }

  private findBestMatch(nominal: number, tail: Float32Array): number {
    const minPos = Math.max(0, nominal - this.maxDelta);
    const maxPos = Math.min(this.bufLen - this.winLen, nominal + this.maxDelta);
    if (maxPos <= minPos) return Math.max(0, minPos);

    let bestPos = Math.min(maxPos, Math.max(minPos, nominal));
    let bestScore = -Infinity;

    // Coarse search (step 2)
    for (let pos = minPos; pos <= maxPos; pos += 2) {
      const score = this.scoreOffset(pos, tail);
      if (score > bestScore) {
        bestScore = score;
        bestPos = pos;
      }
    }

    // Fine refinement (+/- 1 sample)
    const refineStart = Math.max(minPos, bestPos - 1);
    const refineEnd = Math.min(maxPos, bestPos + 1);
    for (let pos = refineStart; pos <= refineEnd; pos++) {
      const score = this.scoreOffset(pos, tail);
      if (score > bestScore) {
        bestScore = score;
        bestPos = pos;
      }
    }

    return bestPos;
  }

  public process(chunk: Float32Array): Float32Array {
    if (this.tempo >= 0.995) {
      return chunk;
    }

    this.appendInput(chunk);
    const outFrames: Float32Array[] = [];

    // Emit initial frame cleanly once enough lookahead samples have arrived
    if (this.overlapTail === null) {
      if (this.bufLen < this.winLen) {
        return new Float32Array(0);
      }
      const firstOut = new Float32Array(this.hs);
      firstOut.set(this.buf.subarray(0, this.hs), 0);
      outFrames.push(firstOut);

      this.overlapTail = new Float32Array(this.ovLen);
      this.overlapTail.set(this.buf.subarray(this.hs, this.winLen), 0);
      this.nominalPos = this.ha;
    }

    // Synthesize pitch-aligned frames while sufficient lookahead exists
    while (this.nominalPos + this.maxDelta + this.winLen <= this.bufLen) {
      const tail = this.overlapTail;
      const bestPos = this.findBestMatch(this.nominalPos, tail);
      const frame = new Float32Array(this.hs);

      for (let i = 0; i < this.ovLen; i++) {
        frame[i] = tail[i] * this.fadeOut[i] + this.buf[bestPos + i] * this.fadeIn[i];
      }
      for (let i = this.ovLen; i < this.hs; i++) {
        frame[i] = this.buf[bestPos + i];
      }
      outFrames.push(frame);

      tail.set(this.buf.subarray(bestPos + this.hs, bestPos + this.winLen), 0);
      this.nominalPos += this.ha;
    }

    this.compactIfNeeded();

    if (outFrames.length === 0) return new Float32Array(0);
    if (outFrames.length === 1) return outFrames[0];

    const totalLen = outFrames.reduce((acc, f) => acc + f.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const f of outFrames) {
      merged.set(f, offset);
      offset += f.length;
    }
    return merged;
  }

  public flush(): Float32Array {
    if (this.tempo >= 0.995) {
      this.reset();
      return new Float32Array(0);
    }

    const outParts: Float32Array[] = [];
    if (this.overlapTail === null) {
      if (this.bufLen > 0) {
        outParts.push(this.buf.slice(0, this.bufLen));
      }
      this.reset();
      return outParts[0] ?? new Float32Array(0);
    }

    const tail = this.overlapTail;
    const remainStart = Math.min(this.nominalPos, this.bufLen);
    const remainLen = this.bufLen - remainStart;

    if (remainLen >= this.ovLen) {
      const blended = new Float32Array(remainLen);
      for (let i = 0; i < this.ovLen; i++) {
        blended[i] =
          tail[i] * this.fadeOut[i] + this.buf[remainStart + i] * this.fadeIn[i];
      }
      for (let i = this.ovLen; i < remainLen; i++) {
        blended[i] = this.buf[remainStart + i];
      }
      outParts.push(blended);
    } else {
      const tailOut = new Float32Array(this.ovLen);
      for (let i = 0; i < this.ovLen; i++) {
        tailOut[i] = tail[i] * this.fadeOut[i];
      }
      outParts.push(tailOut);
    }

    this.reset();
    return outParts[0] ?? new Float32Array(0);
  }
}
