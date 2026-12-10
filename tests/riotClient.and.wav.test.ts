import { describe, expect, it } from 'vitest';
import {
  getAllowedRegionHost,
  RiotApiError,
  validateMatchId,
  validateRiotIdPart,
} from '../server/services/riot/client.ts';
import {
  computePcmRms,
  downsample48kStereoTo16kMono,
  encodePcm16kMonoToWav,
  wipeAudioBuffer,
} from '../server/discord/wavUtils.ts';

describe('Riot client input validation & SSRF protection', () => {
  it('allows only whitelisted region hosts', () => {
    expect(getAllowedRegionHost('kr')).toBe('asia.api.riotgames.com');
    expect(getAllowedRegionHost('na')).toBe('americas.api.riotgames.com');
    expect(() => getAllowedRegionHost('evil.com/')).toThrow(RiotApiError);
    expect(() => getAllowedRegionHost('__proto__')).toThrow(RiotApiError);
  });

  it('validates Riot IDs and match IDs strictly', () => {
    expect(validateRiotIdPart('우유할배', 24)).toBe('우유할배');
    expect(() => validateRiotIdPart('../admin', 24)).toThrow(RiotApiError);
    expect(() => validateRiotIdPart('foo?bar=1', 24)).toThrow(RiotApiError);

    expect(validateMatchId('KR_7123456789')).toBe('KR_7123456789');
    expect(() => validateMatchId('KR_123/../../secret')).toThrow(RiotApiError);
    expect(() => validateMatchId('kr_123')).toThrow(RiotApiError);
  });
});

describe('Discord wavUtils audio handling & buffer wiping', () => {
  it('downsamples, encodes valid RIFF/WAVE header, and zeroes buffers on wipe', () => {
    // 3 stereo frames of 48kHz (12 bytes) -> 1 mono sample of 16kHz (2 bytes)
    const raw = Buffer.alloc(120);
    for (let i = 0; i < 60; i++) {
      raw.writeInt16LE(10000, i * 2);
    }

    const mono = downsample48kStereoTo16kMono(raw);
    expect(mono.length).toBe(20);
    expect(computePcmRms(mono)).toBeGreaterThan(0.2);

    const wav = encodePcm16kMonoToWav(mono);
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.length).toBe(44 + mono.length);

    wipeAudioBuffer(mono);
    expect(mono.every((b) => b === 0)).toBe(true);
  });
});
