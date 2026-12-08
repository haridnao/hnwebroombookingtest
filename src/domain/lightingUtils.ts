import type { RoomStatus } from '../types/classroom';

export type LightingPreset = 'morning' | 'noon' | 'evening' | 'night';
export type LightingMode = 'auto' | LightingPreset;

export interface LightingConfig {
  preset: LightingPreset;
  label: string;
  skyHex: number;
  fogHex: number;
  groundHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyColorHex: number;
  keyIntensity: number;
  keyPosition: [number, number, number];
  rimColorHex: number;
  rimIntensity: number;
  envIntensity: number;
  indoorLightIntensity: number;
  roomCeilingLightIntensity: number;
  screenEmissiveIntensity: number;
  exposure: number;
}

export function resolveLightingPresetFromHour(hour: number): LightingPreset {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 16) return 'noon';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}

export function computeRoomCeilingLightTarget(
  status: RoomStatus,
  config: LightingConfig,
): number {
  return status === 'IN_USE' ? config.roomCeilingLightIntensity : 0;
}

export function getLightingConfig(mode: LightingMode, now: Date = new Date()): LightingConfig {
  const preset: LightingPreset =
    mode === 'auto' ? resolveLightingPresetFromHour(now.getHours()) : mode;

  switch (preset) {
    case 'morning':
      return {
        preset: 'morning',
        label: 'เช้า',
        skyHex: 0xdce4ef,
        fogHex: 0xdce4ef,
        groundHex: 0xcbd5e1,
        hemiSkyHex: 0xf8fafc,
        hemiGroundHex: 0x94a3b8,
        hemiIntensity: 0.52,
        keyColorHex: 0xffedd5,
        keyIntensity: 0.78,
        keyPosition: [18, 16, 12],
        rimColorHex: 0x93c5fd,
        rimIntensity: 0.22,
        envIntensity: 0.3,
        indoorLightIntensity: 0.12,
        roomCeilingLightIntensity: 4.6,
        screenEmissiveIntensity: 0.34,
        exposure: 0.82,
      };
    case 'noon':
      return {
        preset: 'noon',
        label: 'กลางวัน',
        skyHex: 0xdbe3ee,
        fogHex: 0xdbe3ee,
        groundHex: 0xc8d2df,
        hemiSkyHex: 0xe2e8f0,
        hemiGroundHex: 0x94a3b8,
        hemiIntensity: 0.54,
        keyColorHex: 0xfff7ed,
        keyIntensity: 0.82,
        keyPosition: [10, 26, 10],
        rimColorHex: 0x93c5fd,
        rimIntensity: 0.22,
        envIntensity: 0.32,
        indoorLightIntensity: 0.08,
        roomCeilingLightIntensity: 4.2,
        screenEmissiveIntensity: 0.3,
        exposure: 0.83,
      };
    case 'evening':
      return {
        preset: 'evening',
        label: 'เย็น',
        skyHex: 0xc8bed0,
        fogHex: 0xc8bed0,
        groundHex: 0x9ea5b6,
        hemiSkyHex: 0xfdba74,
        hemiGroundHex: 0x475569,
        hemiIntensity: 0.36,
        keyColorHex: 0xffa86b,
        keyIntensity: 0.52,
        keyPosition: [-18, 12, 14],
        rimColorHex: 0xa78bfa,
        rimIntensity: 0.22,
        envIntensity: 0.2,
        indoorLightIntensity: 0.65,
        roomCeilingLightIntensity: 7.6,
        screenEmissiveIntensity: 0.6,
        exposure: 0.8,
      };
    case 'night':
      return {
        preset: 'night',
        label: 'ค่ำ',
        skyHex: 0x131b2b,
        fogHex: 0x131b2b,
        groundHex: 0x1e293b,
        hemiSkyHex: 0x334155,
        hemiGroundHex: 0x0f172a,
        hemiIntensity: 0.22,
        keyColorHex: 0x93c5fd,
        keyIntensity: 0.18,
        keyPosition: [-12, 20, -10],
        rimColorHex: 0x60a5fa,
        rimIntensity: 0.16,
        envIntensity: 0.12,
        indoorLightIntensity: 1.15,
        roomCeilingLightIntensity: 11.5,
        screenEmissiveIntensity: 0.88,
        exposure: 0.78,
      };
  }
}
