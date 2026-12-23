// Sound effects and haptics. Failures are ignored: feedback must never break the game.
import { createAudioPlayer, AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const files = {
  tap: require('../assets/sounds/tap.wav'), deal: require('../assets/sounds/deal.wav'),
  select: require('../assets/sounds/select.wav'), swap: require('../assets/sounds/swap.wav'),
  correct: require('../assets/sounds/correct.wav'), wrong: require('../assets/sounds/wrong.wav'),
  win: require('../assets/sounds/win.wav'),
};
const players: Partial<Record<keyof typeof files, AudioPlayer>> = {};
export const prefs = { sound: true, vibration: true };

export function play(name: keyof typeof files) {
  if (prefs.sound) {
    try {
      const p = (players[name] ??= createAudioPlayer(files[name]));
      p.seekTo(0);
      p.play();
    } catch { /* no audio on this device */ }
  }
  if (prefs.vibration && Platform.OS !== 'web' && name !== 'tap') {
    const done = name === 'correct' || name === 'win'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(name === 'deal' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    done.catch(() => {});
  }
}
