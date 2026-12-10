/**
 * Pure Node.js PCM/WAV utilities for Discord voice audio.
 * Discord Opus streams decode to 48kHz, 2-channel (stereo), signed 16-bit LE PCM.
 * Downsampling to 16kHz mono 16-bit PCM reduces size by 6x while keeping speech crisp for STT.
 */

export const DISCORD_SAMPLE_RATE = 48000;
export const DISCORD_CHANNELS = 2;
export const TARGET_SAMPLE_RATE = 16000;
export const TARGET_CHANNELS = 1;
export const BYTES_PER_SAMPLE = 2; // 16-bit signed LE

/**
 * Downsample 48kHz stereo 16-bit LE PCM to 16kHz mono 16-bit LE PCM (exact 3:1 ratio).
 */
export function downsample48kStereoTo16kMono(pcm48kStereo: Buffer): Buffer {
  const bytesPerStereoFrame = DISCORD_CHANNELS * BYTES_PER_SAMPLE; // 4 bytes
  const stereoFrames = Math.floor(pcm48kStereo.length / bytesPerStereoFrame);
  const outFrames = Math.floor(stereoFrames / 3);
  if (outFrames <= 0) {
    return Buffer.alloc(0);
  }

  const out = Buffer.allocUnsafe(outFrames * BYTES_PER_SAMPLE);
  for (let i = 0; i < outFrames; i++) {
    // Average 3 consecutive stereo frames (6 samples) for simple anti-aliasing
    let sum = 0;
    const baseFrame = i * 3;
    for (let k = 0; k < 3; k++) {
      const offset = (baseFrame + k) * bytesPerStereoFrame;
      const left = pcm48kStereo.readInt16LE(offset);
      const right = pcm48kStereo.readInt16LE(offset + 2);
      sum += (left + right) * 0.5;
    }
    const sample = Math.max(-32768, Math.min(32767, Math.round(sum / 3)));
    out.writeInt16LE(sample, i * BYTES_PER_SAMPLE);
  }
  return out;
}

/**
 * Compute RMS amplitude (0..1) of 16-bit mono PCM buffer to filter pure silence/noise blips.
 */
export function computePcmRms(pcm16Mono: Buffer): number {
  const samples = Math.floor(pcm16Mono.length / BYTES_PER_SAMPLE);
  if (samples === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples; i++) {
    const normalized = pcm16Mono.readInt16LE(i * BYTES_PER_SAMPLE) / 32768;
    sumSq += normalized * normalized;
  }
  return Math.sqrt(sumSq / samples);
}

/**
 * Duration in milliseconds of a 16kHz mono 16-bit PCM buffer.
 */
export function pcm16kMonoDurationMs(pcm16kMono: Buffer): number {
  const samples = pcm16kMono.length / BYTES_PER_SAMPLE;
  return Math.round((samples / TARGET_SAMPLE_RATE) * 1000);
}

/**
 * Generate a 16kHz mono silence buffer of the given duration in milliseconds.
 */
export function createSilence16kMono(durationMs: number): Buffer {
  const samples = Math.max(0, Math.round((TARGET_SAMPLE_RATE * durationMs) / 1000));
  return Buffer.alloc(samples * BYTES_PER_SAMPLE);
}

/**
 * Wrap 16kHz mono 16-bit LE PCM into a standard RIFF WAV buffer in memory.
 */
export function encodePcm16kMonoToWav(pcm16kMono: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = TARGET_SAMPLE_RATE * TARGET_CHANNELS * BYTES_PER_SAMPLE;
  const blockAlign = TARGET_CHANNELS * BYTES_PER_SAMPLE;
  const dataSize = pcm16kMono.length;

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(TARGET_CHANNELS, 22);
  header.writeUInt32LE(TARGET_SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(BYTES_PER_SAMPLE * 8, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcm16kMono]);
}

/**
 * Zero out a Buffer in memory so raw audio bytes are immediately discarded after STT.
 */
export function wipeAudioBuffer(buf: Buffer | null | undefined): void {
  if (buf && buf.length > 0) {
    buf.fill(0);
  }
}
