import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { CharacterDef } from '../../../shared/src/types';
import { C, SERIF } from '../theme';
import Art from './Art';
import { play } from '../feedback';

export const native = Platform.OS !== 'web';

export function Confetti({ count = 60 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;
  const [bits] = useState(() => Array.from({ length: count }, (_, i) => ({
    x: Math.random(), drift: Math.random() * 120 - 60, delay: Math.random() * 0.35, spin: 360 + Math.random() * 720,
    color: [C.gold, '#e5636f', '#4cc38a', '#3aa0ff', '#fbf3df'][i % 5],
  })));
  useEffect(() => { Animated.timing(t, { toValue: 1, duration: 2800, easing: Easing.linear, useNativeDriver: native }).start(); }, [t]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', top: -20, left: b.x * width, width: 8, height: 14, backgroundColor: b.color,
          transform: [
            { translateY: t.interpolate({ inputRange: [0, b.delay, 1], outputRange: [0, 0, height + 60] }) },
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, b.drift] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] }) },
          ],
        }} />
      ))}
    </View>
  );
}

export function CardFace({ character, width = 220 }: { character: CharacterDef; width?: number }) {
  return (
    <View style={[s.card, { width, height: width * 1.4 }]}>
      <Art art={character.art} size={width * 0.72} />
      <Text style={[s.cardName, { fontSize: width * 0.11 }]} numberOfLines={1} adjustsFontSizeToFit>{character.name}</Text>
      <Text style={[s.cardPts, { fontSize: width * 0.07 }]}>{character.points.toLocaleString('en-IN')} points</Text>
    </View>
  );
}

export function CardBack({ width = 220 }: { width?: number }) {
  return (
    <View style={[s.card, s.cardBack, { width, height: width * 1.4 }]}>
      <View style={s.inner}><Text style={{ fontSize: width * 0.3 }}>👑</Text></View>
    </View>
  );
}

/** A card that shuffles in face down and flips when tapped. */
export function FlipCard({ character, onFlipped }: { character: CharacterDef; onFlipped: () => void }) {
  const flip = useRef(new Animated.Value(0)).current;
  const deal = useRef(new Animated.Value(0)).current;
  const [face, setFace] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    play('deal');
    Animated.timing(deal, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [deal]);
  const turn = () => {
    if (busy || face) return;
    setBusy(true);
    play('swap');
    Animated.timing(flip, { toValue: 1, duration: 260, useNativeDriver: native }).start(() => {
      setFace(true);
      Animated.timing(flip, { toValue: 2, duration: 320, useNativeDriver: native }).start(() => onFlipped());
    });
  };
  return (
    <Pressable onPress={turn} accessibilityRole="button" accessibilityLabel="Flip your card" style={{ alignItems: 'center' }}>
      {[-1, 1].map((d) => (
        <Animated.View key={d} pointerEvents="none" style={{
          position: 'absolute',
          opacity: deal.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: deal.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, d * 110, -d * 90, d * 60, 0] }) },
            { rotate: deal.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', `${d * 14}deg`, '0deg'] }) },
          ],
        }}><CardBack /></Animated.View>
      ))}
      <Animated.View style={{ transform: [{ perspective: 900 }, { rotateY: flip.interpolate({ inputRange: [0, 1, 1.001, 2], outputRange: ['0deg', '90deg', '-90deg', '0deg'] }) }] }}>
        {face ? <CardFace character={character} /> : <CardBack />}
      </Animated.View>
    </Pressable>
  );
}

/** Two face-down cards trading places, then the verdict. */
export function SwapOverlay({ from, to, correct, message, onDone }: { from: string; to: string; correct: boolean; message: string; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const [verdict, setVerdict] = useState(false);
  useEffect(() => {
    play('swap');
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: native })
      .start(() => { setVerdict(true); play(correct ? 'correct' : 'wrong'); });
    const timer = setTimeout(onDone, 2900);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (start: number) => ({
    transform: [
      { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [start, -start] }) },
      { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, start > 0 ? 45 : -45, 0] }) },
    ],
  });
  return (
    <Pressable style={s.overlay} onPress={onDone}>
      <View style={s.swapRow}>
        <Animated.View style={[s.abs, move(-85)]}><CardBack width={90} /></Animated.View>
        <Animated.View style={[s.abs, move(85)]}><CardBack width={90} /></Animated.View>
      </View>
      <View style={s.names}><Text style={s.name} numberOfLines={1}>{from}</Text><Text style={s.name} numberOfLines={1}>{to}</Text></View>
      {verdict && <Text style={[s.verdict, { color: correct ? C.ok : C.bad }]}>{correct ? 'Correct!' : 'Wrong guess'}</Text>}
      {verdict && <Text style={s.msg}>{message}</Text>}
      {verdict && correct && <Confetti />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 3, borderColor: C.gold, backgroundColor: C.panelHi, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 },
  cardBack: { backgroundColor: C.maroon },
  inner: { flex: 1, alignSelf: 'stretch', borderRadius: 12, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  cardName: { color: C.gold, fontFamily: SERIF, fontWeight: '800' },
  cardPts: { color: C.text },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,4,22,0.93)', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  swapRow: { height: 180, width: 280, alignItems: 'center', justifyContent: 'center' },
  abs: { position: 'absolute' },
  names: { flexDirection: 'row', width: 280, justifyContent: 'space-between' },
  name: { color: C.text, fontWeight: '700', width: 110, textAlign: 'center' },
  verdict: { fontSize: 30, fontWeight: '900', fontFamily: SERIF },
  msg: { color: C.text, textAlign: 'center', fontSize: 16 },
});
