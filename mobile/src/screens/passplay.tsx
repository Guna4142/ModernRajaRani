import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS } from '../../../shared/src/characters';
import { characterOf } from '../../../shared/src/engine/scoring';
import type { RoomState } from '../../../shared/src/engine/state';
import { publicRoom } from '../../../shared/src/engine/views';
import type { CharacterDef, Settings } from '../../../shared/src/types';
import { CharacterEditor, characterProblem } from '../components/config';
import { Confetti, FlipCard, SwapOverlay } from '../components/effects';
import { Avatar, Button, Choice, Dialog, Field, P, Panel, Screen, Stepper, s } from '../components/ui';
import { useLocal } from '../local/store';
import { C, SERIF } from '../theme';
import { RoundDetail, Standings } from './results';

export default function PassPlay() {
  const { room, stage, swap, error, clearSwap } = useLocal();
  return (
    <View style={{ flex: 1 }}>
      {!room ? <Setup />
        : room.status !== 'in_round' ? <Scores room={room} />
          : stage.kind === 'table' ? <Table room={room} />
            : <Handover key={stage.kind === 'deal' ? `d${stage.index}` : 'swap'} room={room}
                playerId={stage.kind === 'deal' ? room.players[stage.index].id : stage.playerId} />}
      {error && <Pressable style={st.error} onPress={() => useLocal.setState({ error: null })}><Text style={st.errorText}>{error}</Text></Pressable>}
      {swap && <SwapOverlay key={swap.n} from={swap.from} to={swap.to} correct={swap.correct} message={swap.message} onDone={clearSwap} />}
    </View>
  );
}

function Setup() {
  const { start, leave } = useLocal();
  const [names, setNames] = useState(['', '', '', '']);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [characters, setCharacters] = useState<CharacterDef[] | null>(null);
  const [open, setOpen] = useState(false);
  const patch = (p: Partial<Settings>) => setSettings((v) => ({ ...v, ...p }));
  const filled = names.map((n) => n.trim().toLowerCase());
  const problem = filled.some((n) => !n) ? 'Enter every player’s name'
    : new Set(filled).size !== filled.length ? 'Names must be different'
      : characters ? characterProblem(characters, names.length) : null;
  return (
    <Screen title="Pass and Play" onBack={leave}
      footer={<Button label={problem ?? 'Deal the cards'} disabled={!!problem} onPress={() => start(names, settings, characters)} />}>
      <P muted center>One phone for everyone. No internet needed.</P>
      <Panel title={`Players (${names.length})`}>
        {names.map((name, i) => (
          <View key={i} style={s.row}>
            <Avatar index={i} size={38} />
            <View style={{ flex: 1 }}>
              <Field label={`Player ${i + 1}`} value={name} maxLength={16} placeholder="Name"
                onChangeText={(t) => setNames(names.map((n, j) => (j === i ? t : n)))} />
            </View>
            {names.length > MIN_PLAYERS && <Button small kind="ghost" label="✕" onPress={() => setNames(names.filter((_, j) => j !== i))} />}
          </View>
        ))}
        {names.length < MAX_PLAYERS && <Button small kind="ghost" label="+ Add player" onPress={() => setNames([...names, ''])} />}
      </Panel>
      <Panel title="Game settings">
        <Stepper label="Number of rounds" value={settings.totalRounds} min={1} max={20} onChange={(v) => patch({ totalRounds: v })} />
        <Choice label="Round ends" value={settings.endCondition}
          options={[{ value: 'guesses', label: 'N guesses or Queen found' }, { value: 'first_correct', label: 'Only when Queen found' }]}
          onChange={(v) => patch({ endCondition: v, gameMode: 'custom' })} />
        {settings.endCondition === 'guesses' && <Stepper label="Guesses per round" value={settings.guessLimit} min={1} max={100} onChange={(v) => patch({ guessLimit: v, gameMode: 'custom' })} />}
        <Choice label="Scoring" value={settings.scoringMode}
          options={[{ value: 'final', label: 'Final cards' }, { value: 'initial', label: 'First dealt cards' }]}
          onChange={(v) => patch({ scoringMode: v })} />
      </Panel>
      <Button kind="ghost" label={open ? 'Hide characters' : 'Customize characters and points'} onPress={() => setOpen(!open)} />
      {open && <CharacterEditor list={characters} players={names.length} onChange={setCharacters} />}
    </Screen>
  );
}

/** Covered screen first, so only the named player sees the card. */
function Handover({ room, playerId }: { room: RoomState; playerId: string }) {
  const { nextViewer, stage } = useLocal();
  const [ready, setReady] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const player = room.players.find((p) => p.id === playerId)!;
  const round = room.round!;
  const changed = stage.kind === 'swap';

  if (!ready) {
    return (
      <Screen title={`Round ${round.number}`} footer={<Button label={`I am ${player.name}`} onPress={() => setReady(true)} />}>
        <View style={st.pass}>
          <Text style={{ fontSize: 56 }}>📱</Text>
          <P center muted>Pass the phone to</P>
          <Avatar index={player.avatar} size={96} ring={C.gold} />
          <Text style={st.name}>{player.name}</Text>
          <P center muted>{changed ? 'Your card has changed. Look at it in secret.' : 'Nobody else should be looking.'}</P>
        </View>
      </Screen>
    );
  }
  return (
    <Screen title={player.name} footer={<Button label="Hide my card" disabled={!flipped} onPress={nextViewer} />}>
      <P center>{flipped ? 'Remember it, then hide it.' : 'Tap the card to reveal it.'}</P>
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <FlipCard character={characterOf(round, round.hands[playerId])} onFlipped={() => setFlipped(true)} />
      </View>
    </Screen>
  );
}

/** Safe for everyone to see: no hidden cards are shown here. */
function Table({ room }: { room: RoomState }) {
  const { guess, endRound, deal, quit, leave, swap } = useLocal();
  const [target, setTarget] = useState<string | null>(null);
  const [peek, setPeek] = useState<{ id: string; shown: boolean } | 'choose' | null>(null);
  const [menu, setMenu] = useState(false);
  const round = room.round!;
  const king = room.players.find((p) => p.id === round.kingId)!;
  const picked = room.players.find((p) => p.id === target);
  const peeker = typeof peek === 'object' && peek ? room.players.find((p) => p.id === peek.id)! : null;
  const kingName = round.characterList.find((c) => c.kind === 'king')!.name;
  const queenName = round.characterList.find((c) => c.kind === 'queen')!.name;
  const limit = room.settings.endCondition === 'guesses' ? `/${room.settings.guessLimit}` : '';
  useEffect(() => setTarget(null), [round.kingId]);

  return (
    <Screen title={`Round ${round.number} of ${room.settings.totalRounds}`} footer={
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button kind="ghost" label="See my card" onPress={() => setPeek('choose')} /></View>
        <View style={{ flex: 1 }}><Button kind="ghost" label="Menu" onPress={() => setMenu(true)} /></View>
      </View>
    }>
      <View style={st.kingBar}>
        <Text style={st.kingText}>👑 {king.name} is the {kingName}</Text>
        <Text style={[s.p, { textAlign: 'center' }]}>{king.name}, take the phone and tap who you think is the {queenName}.</Text>
        <Text style={s.label}>Guesses: {round.guesses.length}{limit}</Text>
      </View>
      <View style={st.grid}>
        {room.players.map((p) => {
          const isKing = p.id === round.kingId;
          return (
            <Pressable key={p.id} disabled={isKing || !!swap} onPress={() => setTarget(p.id)} accessibilityRole="button"
              accessibilityLabel={`Player ${p.name}`} style={[st.tile, isKing && st.tileKing, p.id === target && st.tilePicked]}>
              <Avatar index={p.avatar} size={52} ring={p.id === target ? C.bad : isKing ? C.gold : undefined} />
              <Text style={[s.p, { fontWeight: '700' }]} numberOfLines={1}>{p.name}</Text>
              <Text style={{ color: isKing ? C.gold : C.muted, fontSize: 12 }}>{isKing ? `👑 ${kingName}` : '· · ·'}</Text>
            </Pressable>
          );
        })}
      </View>
      <Panel title="Scoreboard">
        {[...room.players].sort((a, b) => b.totalScore - a.totalScore).map((p) => (
          <View key={p.id} style={s.row}><Text style={[s.p, { flex: 1 }]}>{p.name}</Text><Text style={st.pts}>{p.totalScore.toLocaleString('en-IN')}</Text></View>
        ))}
      </Panel>
      {!!round.guesses.length && (
        <Panel title="Guesses">
          {[...round.guesses].reverse().map((g) => <P key={g.n} muted>{g.n}. {g.kingName} picked {g.targetName}: {g.correct ? 'correct' : 'wrong'}</P>)}
        </Panel>
      )}

      <Dialog visible={!!picked} title="Confirm your guess">
        <P>{king.name}, is {picked?.name} holding the {queenName}?</P>
        <Button label="Confirm guess" onPress={() => { setTarget(null); guess(target!); }} />
        <Button kind="ghost" label="Choose someone else" onPress={() => setTarget(null)} />
      </Dialog>

      <Dialog visible={peek === 'choose'} title="Whose card?">
        <View style={s.chips}>
          {room.players.map((p) => <Button key={p.id} small kind="ghost" label={p.name} onPress={() => setPeek({ id: p.id, shown: false })} />)}
        </View>
        <Button kind="ghost" label="Cancel" onPress={() => setPeek(null)} />
      </Dialog>
      <Dialog visible={!!peeker} title={peeker?.name ?? ''}>
        {peeker && typeof peek === 'object' && peek && (peek.shown
          ? <Text style={st.name}>{characterOf(round, round.hands[peeker.id]).name}</Text>
          : <><P>Pass the phone to {peeker.name}. Nobody else should be looking.</P>
              <Button label={`I am ${peeker.name}, show it`} onPress={() => setPeek({ id: peeker.id, shown: true })} /></>)}
        <Button kind="ghost" label={peek && typeof peek === 'object' && peek.shown ? 'Hide' : 'Cancel'} onPress={() => setPeek(null)} />
      </Dialog>

      <Dialog visible={menu} title="Game menu">
        <Button label="End round and score" onPress={() => { setMenu(false); endRound(); }} />
        <Button kind="ghost" label="Restart round (re-deal)" onPress={() => { setMenu(false); deal(); }} />
        <Button kind="ghost" label="Main menu (game is saved)" onPress={leave} />
        <Button kind="danger" label="Quit game (deletes scores)" onPress={quit} />
        <Button kind="ghost" label="Back to game" onPress={() => setMenu(false)} />
      </Dialog>
    </Screen>
  );
}

function Scores({ room }: { room: RoomState }) {
  const { deal, playAgain, quit, leave, swap } = useLocal();
  const view = publicRoom(room);
  const over = room.status === 'game_over';
  const best = Math.max(...room.players.map((p) => p.totalScore));
  return (
    <View style={{ flex: 1 }}>
      <Screen title={over ? 'Final Leaderboard' : 'Round Results'} onBack={leave} footer={
        <>
          <Button label={over ? 'Play Again' : 'Next round'} onPress={over ? playAgain : deal} />
          <Button kind="ghost" small label="End game" onPress={quit} />
        </>
      }>
        {over && <Text style={st.name}>👑 {room.players.filter((p) => p.totalScore === best).map((p) => p.name).join(', ')} wins the game!</Text>}
        {over && <Standings room={view} />}
        <RoundDetail room={view} />
        {!over && <Standings room={view} />}
      </Screen>
      {!swap && <Confetti key={room.roundsPlayed} />}
    </View>
  );
}

const st = StyleSheet.create({
  pass: { alignItems: 'center', gap: 12, paddingVertical: 36 },
  name: { color: C.gold, fontSize: 30, fontWeight: '900', fontFamily: SERIF, textAlign: 'center' },
  kingBar: { backgroundColor: C.maroon, borderRadius: 16, borderWidth: 1.5, borderColor: C.gold, padding: 14, alignItems: 'center', gap: 4 },
  kingText: { color: C.gold, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  tile: { width: '47%', backgroundColor: C.panel, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', padding: 10, gap: 3 },
  tileKing: { borderColor: C.gold, backgroundColor: C.panelHi },
  tilePicked: { borderColor: C.bad },
  pts: { color: C.gold, fontWeight: '800' },
  error: { position: 'absolute', left: 14, right: 14, top: 50, backgroundColor: C.maroon, borderColor: C.gold, borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { color: C.text, textAlign: 'center', fontWeight: '600' },
});
