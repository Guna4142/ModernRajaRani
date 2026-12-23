import { useState } from 'react';
import type { PublicRoom } from '../../../shared/src/types';
import { Text, View } from 'react-native';
import Art from '../components/Art';
import { Confetti } from '../components/effects';
import { Avatar, Button, Dialog, P, Panel, Screen, s } from '../components/ui';
import { leaveRoom, myId, useApp } from '../state/store';
import { C, SERIF } from '../theme';

const num = (n: number) => n.toLocaleString('en-IN');

export function Standings({ room }: { room: PublicRoom }) {
  const ranked = [...room.players].sort((a, b) => b.totalScore - a.totalScore);
  return (
    <Panel title="Leaderboard">
      {ranked.map((p) => {
        const rank = ranked.findIndex((x) => x.totalScore === p.totalScore) + 1;
        return (
          <View key={p.id} style={[s.row, rank === 1 && { backgroundColor: C.panelHi, borderRadius: 10, padding: 4 }]}>
            <Text style={{ color: C.gold, width: 24, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][rank - 1] ?? rank}</Text>
            <Avatar index={p.avatar} size={32} />
            <View style={{ flex: 1 }}>
              <P>{p.name}</P>
              <Text style={{ color: C.muted, fontSize: 11 }}>
                {room.results.map((r) => `R${r.number}: ${num(r.rows.find((x) => x.playerId === p.id)?.points ?? 0)}`).join('  ')}
              </Text>
            </View>
            <Text style={{ color: C.gold, fontWeight: '800' }}>{num(p.totalScore)}</Text>
          </View>
        );
      })}
    </Panel>
  );
}

export function RoundDetail({ room, me = '' }: { room: PublicRoom; me?: string }) {
  const result = room.results[room.results.length - 1];
  if (!result) return null;
  const right = result.guesses.filter((g) => g.correct).length;
  const winners = result.rows.filter((r) => result.winnerIds.includes(r.playerId)).map((r) => r.playerName).join(', ');
  return (
    <>
      <View style={{ alignItems: 'center' }}>
        <Text style={{ fontSize: 40 }}>🏆</Text>
        <Text style={{ color: C.gold, fontSize: 24, fontFamily: SERIF, fontWeight: '900', textAlign: 'center' }}>{winners} won round {result.number}!</Text>
      </View>
      <Panel title="Final cards">
        {result.rows.map((r) => (
          <View key={r.playerId} style={s.row}>
            <Art art={r.character.art} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[s.p, { fontWeight: '700' }]}>{r.playerName}{r.playerId === me ? ' (you)' : ''}</Text>
              <Text style={s.label}>{r.character.name}{result.scoringMode === 'initial' ? ` · dealt ${r.initialCharacter.name}` : ''}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: C.gold, fontWeight: '800' }}>+{num(r.points)}</Text>
              <Text style={s.label}>total {num(r.total)} · #{r.rank}</Text>
            </View>
          </View>
        ))}
      </Panel>
      <Panel title={`Guesses: ${result.guesses.length} (${right} correct, ${result.guesses.length - right} wrong)`}>
        {result.guesses.map((g) => <P key={g.n} muted>{g.n}. {g.kingName} picked {g.targetName} {g.correct ? '✅' : '❌'}</P>)}
      </Panel>
    </>
  );
}

function Exit() {
  const room = useApp((a) => a.room)!;
  const [open, setOpen] = useState(false);
  const host = room.hostId === myId();
  return (
    <>
      <Button kind="ghost" small label="Exit game" onPress={() => setOpen(true)} />
      <Dialog visible={open} title="Exit the game?">
        <P>{host ? 'Another player will become host.' : 'You cannot rejoin once the game has started.'}</P>
        <Button kind="danger" label="Exit" onPress={leaveRoom} />
        <Button kind="ghost" label="Stay" onPress={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

export function Results() {
  const { room, send, busy } = useApp();
  const r = room!;
  const host = r.hostId === myId();
  return (
    <View style={{ flex: 1 }}>
      <Screen title="Round Results" footer={
        <>
          {host ? (
            <>
              <Button label="Next round" busy={busy} onPress={() => send('game:start')} />
              <Button kind="ghost" small label="Back to lobby (resets scores)" onPress={() => send('game:playAgain')} />
            </>
          ) : <P center muted>Waiting for the host to start the next round…</P>}
          <Exit />
        </>
      }>
        {r.results.length && !r.roundCancelled ? <RoundDetail room={r} me={myId()} /> : <P center>The round was cancelled. No points were awarded.</P>}
        <Standings room={r} />
      </Screen>
      {!!r.results.length && !r.roundCancelled && <Confetti key={r.results.length} />}
    </View>
  );
}

export function FinalBoard() {
  const { room, send, busy } = useApp();
  const r = room!;
  const best = Math.max(...r.players.map((p) => p.totalScore));
  return (
    <View style={{ flex: 1 }}>
      <Screen title="Final Leaderboard" footer={
        <>
          {r.hostId === myId() ? <Button label="Play Again" busy={busy} onPress={() => send('game:playAgain')} /> : <P center muted>The host can start a new game.</P>}
          <Exit />
        </>
      }>
        <Text style={{ color: C.gold, fontSize: 26, fontFamily: SERIF, fontWeight: '900', textAlign: 'center' }}>
          👑 {r.players.filter((p) => p.totalScore === best).map((p) => p.name).join(', ')} wins the game!
        </Text>
        <Standings room={r} />
        <RoundDetail room={r} me={myId()} />
      </Screen>
      <Confetti count={90} />
    </View>
  );
}
