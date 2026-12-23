import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Art from '../components/Art';
import { FlipCard } from '../components/effects';
import { Avatar, Button, Dialog, P, Panel, Screen, s } from '../components/ui';
import { leaveRoom, myId, useApp } from '../state/store';
import { C } from '../theme';

export function Reveal() {
  const { hand, room, set } = useApp();
  const [flipped, setFlipped] = useState(false);
  return (
    <Screen title={`Round ${room!.round!.number}`}
      footer={<Button label="Continue to the game" disabled={!flipped} onPress={() => set({ seenRoundId: hand!.roundId })} />}>
      <P center>{flipped ? 'Keep it secret!' : 'The cards are shuffled. Tap yours to reveal it. Keep your screen hidden.'}</P>
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <FlipCard character={hand!.character} onFlipped={() => setFlipped(true)} />
      </View>
    </Screen>
  );
}

export function Game() {
  const { room, hand, log, send, busy } = useApp();
  const [hidden, setHidden] = useState(true);
  const [menu, setMenu] = useState<null | 'menu' | 'leave'>(null);
  const r = room!;
  const round = r.round!;
  const me = myId();
  const host = r.hostId === me;
  const iAmKing = round.kingId === me;
  const player = (id: string | null) => r.players.find((p) => p.id === id);
  const king = player(round.kingId);
  const selected = player(round.selectedId);
  const mine = hand && hand.roundId === round.roundId ? hand.character : null;
  const kingName = round.characterList.find((c) => c.kind === 'king')!.name;
  const queenName = round.characterList.find((c) => c.kind === 'queen')!.name;
  const limit = r.settings.endCondition === 'guesses' ? `/${r.settings.guessLimit}` : '';

  return (
    <Screen title={`Round ${round.number} of ${r.settings.totalRounds}`} footer={
      <Pressable onPress={() => setHidden(!hidden)} accessibilityRole="button" accessibilityLabel="Show or hide your card" style={st.mine}>
        {mine && !hidden ? <Art art={mine.art} size={52} /> : <Text style={{ fontSize: 36 }}>🂠</Text>}
        <View style={{ flex: 1 }}>
          <Text style={s.label}>YOUR CARD · tap to {hidden ? 'show' : 'hide'}</Text>
          <Text style={st.mineName}>{hidden || !mine ? 'Hidden' : `${mine.name} · ${mine.points.toLocaleString('en-IN')}`}</Text>
        </View>
        <Button small kind="ghost" label="Menu" onPress={() => setMenu('menu')} />
      </Pressable>
    }>
      <View style={st.kingBar}>
        <Text style={st.kingText}>👑 {iAmKing ? `You are the ${kingName}!` : `${king?.name} is the ${kingName}`}</Text>
        <Text style={s.p}>
          {selected ? `${iAmKing ? 'You have' : `${king?.name} has`} selected ${selected.name}…`
            : iAmKing ? `Tap the player you think is the ${queenName}.` : 'Waiting for the guess…'}
        </Text>
        <Text style={s.label}>Guesses: {round.guesses.length}{limit}</Text>
      </View>

      <View style={st.grid}>
        {r.players.map((p) => {
          const isKing = p.id === round.kingId;
          const picked = p.id === round.selectedId;
          const can = iAmKing && !isKing && !busy;
          return (
            <Pressable key={p.id} disabled={!can} onPress={() => send('game:select', { targetId: p.id })}
              accessibilityRole="button" accessibilityLabel={`Player ${p.name}`}
              style={[st.tile, isKing && st.tileKing, picked && st.tilePicked]}>
              <Avatar index={p.avatar} size={52} ring={picked ? C.bad : isKing ? C.gold : undefined} />
              <Text style={[s.p, { fontWeight: '700' }]} numberOfLines={1}>{p.name}{p.id === me ? ' (you)' : ''}</Text>
              <Text style={{ color: isKing ? C.gold : picked ? C.bad : C.muted, fontSize: 12 }}>
                {!p.connected ? 'Offline' : isKing ? `👑 ${kingName}` : picked ? 'Selected' : '· · ·'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Panel title="Scoreboard">
        {[...r.players].sort((a, b) => b.totalScore - a.totalScore).map((p) => (
          <View key={p.id} style={s.row}><Text style={[s.p, { flex: 1 }]}>{p.name}</Text><Text style={st.pts}>{p.totalScore.toLocaleString('en-IN')}</Text></View>
        ))}
      </Panel>
      <Panel title="Game history">
        {(log.length ? log : round.guesses.map((g) => `${g.kingName} picked ${g.targetName}: ${g.correct ? 'correct' : 'wrong'}.`))
          .slice().reverse().map((line, i) => <P key={i} muted={i > 0}>{line}</P>)}
        {!log.length && !round.guesses.length && <P muted>No guesses yet.</P>}
      </Panel>

      <Dialog visible={iAmKing && !!selected} title="Confirm your guess">
        <P>Is {selected?.name} holding the {queenName}?</P>
        <Button label="Confirm guess" busy={busy} onPress={() => send('game:guess', { targetId: round.selectedId, turn: round.turn, roundId: round.roundId })} />
        <Button kind="ghost" label="Choose someone else" onPress={() => send('game:select', { targetId: null })} />
      </Dialog>

      <Dialog visible={menu === 'menu'} title="Game menu">
        {host && <Button label="End round and score" onPress={() => { setMenu(null); send('game:endRound'); }} />}
        {host && <Button kind="ghost" label="Restart round (re-deal)" onPress={() => { setMenu(null); send('game:restartRound'); }} />}
        <Button kind="danger" label="Leave game" onPress={() => setMenu('leave')} />
        <Button kind="ghost" label="Back to game" onPress={() => setMenu(null)} />
      </Dialog>
      <Dialog visible={menu === 'leave'} title="Leave the game?">
        <P>This cancels the current round for everyone. No points are given for it.</P>
        <Button kind="danger" label="Leave" onPress={leaveRoom} />
        <Button kind="ghost" label="Stay" onPress={() => setMenu(null)} />
      </Dialog>
    </Screen>
  );
}

const st = StyleSheet.create({
  kingBar: { backgroundColor: C.maroon, borderRadius: 16, borderWidth: 1.5, borderColor: C.gold, padding: 14, alignItems: 'center', gap: 4 },
  kingText: { color: C.gold, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tile: { width: '47%', backgroundColor: C.panel, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', padding: 10, gap: 3 },
  tileKing: { borderColor: C.gold, backgroundColor: C.panelHi },
  tilePicked: { borderColor: C.bad, backgroundColor: '#4a1a3f' },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.panel, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: C.gold },
  mineName: { color: C.gold, fontSize: 18, fontWeight: '800' },
  pts: { color: C.gold, fontWeight: '800' },
});
