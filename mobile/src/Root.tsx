import { useEffect } from 'react';
import { BackHandler, StatusBar, StyleSheet, Text, View, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SwapOverlay } from './components/effects';
import { CreateGame, HowTo, JoinGame, Leaderboard, Settings, Welcome } from './screens/menu';
import Lobby from './screens/Lobby';
import { Game, Reveal } from './screens/play';
import { FinalBoard, Results } from './screens/results';
import PassPlay from './screens/passplay';
import { useLocal } from './local/store';
import { useApp } from './state/store';
import { C } from './theme';

function Current() {
  const { screen, room, hand, seenRoundId } = useApp();
  const local = useLocal((l) => l.open);
  if (local) return <PassPlay />;
  if (room) {
    if (room.status === 'lobby') return <Lobby />;
    if (room.status === 'in_round' && room.round) {
      return hand && hand.roundId === room.round.roundId && seenRoundId !== room.round.roundId
        ? <Reveal key={room.round.roundId} /> : <Game />;
    }
    return room.status === 'game_over' ? <FinalBoard /> : <Results />;
  }
  return { welcome: <Welcome />, create: <CreateGame />, join: <JoinGame />, leaderboard: <Leaderboard />, howto: <HowTo />, settings: <Settings /> }[screen];
}

function Banner() {
  const { error, set, room, connected } = useApp();
  const inset = useSafeAreaInsets();
  const offline = room && !connected;
  if (!error && !offline) return null;
  return (
    <Pressable onPress={() => set({ error: null })} style={[s.banner, { top: inset.top + 6 }]} accessibilityRole="alert">
      <Text style={s.bannerText}>{offline ? 'Connection lost. Reconnecting…' : error}</Text>
    </Pressable>
  );
}

export default function Root() {
  const { ready, load, swap, set, screen, room, go } = useApp();
  const local = useLocal((l) => l.open);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const local = useLocal.getState();
      if (local.open) { local.leave(); return true; } // the game is saved
      if (room) return true; // leave through the on-screen button, not by accident
      if (screen !== 'welcome') { go('welcome'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [room, screen, go]);
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar barStyle="light-content" />
        {ready ? <Current /> : <ActivityIndicator style={{ flex: 1 }} color={C.gold} />}
        {!local && <Banner />}
        {!local && swap && room && (
          <SwapOverlay key={swap.guess.n + swap.newKingId} from={swap.guess.kingName} to={swap.guess.targetName}
            correct={swap.guess.correct} message={swap.message} onDone={() => set({ swap: null })} />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  banner: { position: 'absolute', left: 14, right: 14, backgroundColor: C.maroon, borderColor: C.gold, borderWidth: 1, borderRadius: 12, padding: 12, zIndex: 20 },
  bannerText: { color: C.text, textAlign: 'center', fontWeight: '600' },
});
