import { Platform } from 'react-native';
import type { ArtKey } from '../../shared/src/types';

export const C = {
  bg: '#150a2b', panel: '#24123f', panelHi: '#33195a', purple: '#5b2a86', gold: '#e9b949',
  goldDim: '#8a6d2f', maroon: '#7a1f3d', blue: '#23408e', text: '#fbf3df', muted: '#b9a9d6',
  ok: '#4cc38a', bad: '#e5636f',
};
export const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });
export const AVATARS = ['🦚', '🐘', '🐯', '🦁', '🐎', '🦜', '🐍', '🦌', '🪷', '🌞', '🌙', '⭐'];
export const ART_BG: Record<ArtKey, string> = {
  king: C.maroon, queen: C.purple, prince: C.blue, princess: '#9c2f6b', minister: '#1f6f6a',
  police: '#8a6a1f', thief: '#2b2b3a', commander: '#3f5a2a', custom: '#4a3a7a',
};
