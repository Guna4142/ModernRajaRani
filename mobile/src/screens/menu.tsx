import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { DEFAULT_SETTINGS, PREDEFINED, defaultCharacters } from '../../../shared/src/characters';
import type { CharacterDef, HistoryEntry, LeaderboardEntry, Settings as GameSettings } from '../../../shared/src/types';
import Art from '../components/Art';
import { CharacterEditor, SettingsForm, characterProblem } from '../components/config';
import { Avatar, Button, Choice, Field, P, Panel, Screen, s } from '../components/ui';
import { useLocal } from '../local/store';
import { myId, useApp } from '../state/store';
import { AVATARS, C, SERIF } from '../theme';

export function Welcome() {
  const { go, busy, lastRoom, resume } = useApp();
  return (
    <Screen>
      <View style={st.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <Art art="queen" size={84} /><Art art="king" size={120} /><Art art="police" size={84} />
        </View>
        <Text style={st.modern}>M O D E R N</Text>
        <Text style={st.logo}>Raja Rani</Text>
        <Text style={st.tag}>Find the Queen. Keep your crown.</Text>
      </View>
      {lastRoom && <Button label={`Rejoin game ${lastRoom}`} onPress={resume} busy={busy} />}
      <Button label="Pass and Play (one phone)" onPress={() => useLocal.getState().enter()} />
      <Button label="Create Online Game" onPress={() => go('create')} />
      <Button label="Join Online Game" onPress={() => go('join')} />
      <Button kind="ghost" label="How to Play" onPress={() => go('howto')} />
      <Button kind="ghost" label="Leaderboard" onPress={() => go('leaderboard')} />
      <Button kind="ghost" label="Settings" onPress={() => go('settings')} />
    </Screen>
  );
}

export function ProfileFields() {
  const { name, avatar, save } = useApp();
  return (
    <Panel title="Your profile">
      <Field label="Player name" value={name} maxLength={16} placeholder="Enter your name" onChangeText={(t) => save({ name: t })} />
      <View style={s.chips}>
        {AVATARS.map((_, i) => (
          <Pressable key={i} onPress={() => save({ avatar: i })} accessibilityRole="button" accessibilityLabel={`Avatar ${i + 1}`}>
            <Avatar index={i} size={38} ring={avatar === i ? C.gold : 'transparent'} />
          </Pressable>
        ))}
      </View>
    </Panel>
  );
}

async function enter(event: string, payload: object) {
  const { send, name, avatar, set } = useApp.getState();
  if (!name.trim()) return set({ error: 'Enter your name first.' });
  if (await send('profile:update', { name, avatar })) await send(event, { ...payload, name });
}

export function CreateGame() {
  const { go, busy } = useApp();
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [characters, setCharacters] = useState<CharacterDef[] | null>(null);
  const [open, setOpen] = useState(false);
  const problem = characters && characterProblem(characters, settings.maxPlayers);
  return (
    <Screen title="Create Game" onBack={() => go('welcome')}
      footer={<Button label="Create Room" busy={busy} disabled={!!problem} onPress={() => enter('room:create', { settings, characters })} />}>
      <ProfileFields />
      <SettingsForm value={settings} onChange={(p) => setSettings((v) => ({ ...v, ...p }))} />
      <Button kind="ghost" label={open ? 'Hide characters' : 'Customize characters and points'} onPress={() => setOpen(!open)} />
      {open && <CharacterEditor list={characters} players={settings.maxPlayers} onChange={setCharacters} />}
      {!open && <P muted center>{characters ? 'Custom cards set.' : `Default cards are used, based on how many players join (up to: ${defaultCharacters(settings.maxPlayers).map((c) => c.name).join(', ')}).`}</P>}
    </Screen>
  );
}

export function JoinGame() {
  const { go, busy, name } = useApp();
  const [code, setCode] = useState('');
  return (
    <Screen title="Join Game" onBack={() => go('welcome')}
      footer={<Button label="Join" busy={busy} disabled={!name.trim() || code.length !== 6} onPress={() => enter('room:join', { code })} />}>
      <ProfileFields />
      <Panel title="Room">
        <Field label="Room code" value={code} maxLength={6} autoCapitalize="characters" placeholder="6 characters"
          onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))} style={{ fontSize: 26, letterSpacing: 6, textAlign: 'center' }} />
        {!name.trim() && <P muted>Enter your name to continue.</P>}
        {code.length > 0 && code.length < 6 && <P muted>Room codes have 6 characters.</P>}
      </Panel>
    </Screen>
  );
}

export function Leaderboard() {
  const { go, api } = useApp();
  const [tab, setTab] = useState<'all' | 'mine'>('all');
  const [board, setBoard] = useState<LeaderboardEntry[] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState('');
  const load = () => {
    setError(''); setBoard(null);
    Promise.all([api<LeaderboardEntry[]>('/leaderboard'), api<HistoryEntry[]>('/history')])
      .then(([b, h]) => { setHistory(h); setBoard(b); })
      .catch((e) => setError(e.message));
  };
  useEffect(load, [api]);
  return (
    <Screen title="Leaderboard" onBack={() => go('welcome')}>
      <Choice label="Show" value={tab} options={[{ value: 'all', label: 'All players' }, { value: 'mine', label: 'My game history' }]} onChange={setTab} />
      {error ? <><P>{error}</P><Button label="Try again" onPress={load} /></> : !board ? <ActivityIndicator color={C.gold} /> : tab === 'all' ? (
        <Panel>
          {!board.length && <P muted>No finished rounds yet.</P>}
          {board.map((e, i) => (
            <View key={e.playerId} style={s.row}>
              <Text style={st.rank}>{['🥇', '🥈', '🥉'][i] ?? i + 1}</Text>
              <Text style={[s.p, { flex: 1, color: e.playerId === myId() ? C.gold : C.text }]}>{e.name}</Text>
              <P muted>{e.rounds} rounds · {e.wins} won</P>
              <Text style={st.points}>{e.points.toLocaleString('en-IN')}</Text>
            </View>
          ))}
        </Panel>
      ) : (
        <Panel>
          {!history.length && <P muted>You have not finished a round yet.</P>}
          {history.map((h, i) => (
            <View key={i} style={s.row}>
              <Text style={[s.p, { flex: 1 }]}>{h.won ? '🏆 ' : ''}{h.character}</Text>
              <P muted>{h.roomCode} · round {h.round} · {new Date(h.playedAt).toLocaleDateString()}</P>
              <Text style={st.points}>{h.points.toLocaleString('en-IN')}</Text>
            </View>
          ))}
        </Panel>
      )}
    </Screen>
  );
}

const Step = ({ n, title, cards, children }: { n: number; title: string; cards?: [string, string][]; children: string }) => (
  <Panel title={`${n}. ${title}`}>
    <P>{children}</P>
    {cards && (
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {cards.map(([who, id]) => (
          <View key={who} style={{ alignItems: 'center', gap: 2 }}>
            <Art art={PREDEFINED.find((p) => p.id === id)!.art} size={54} />
            <Text style={s.label}>{who}</Text>
          </View>
        ))}
      </View>
    )}
  </Panel>
);

export function HowTo() {
  const go = useApp((a) => a.go);
  return (
    <Screen title="How to Play" onBack={() => go('welcome')}>
      <Step n={1} title="Everyone gets a secret card" cards={[['A', 'king'], ['B', 'queen'], ['C', 'police'], ['D', 'thief']]}>
        4 to 8 players, one card each. Only you can see yours. The King announces themselves and starts.
      </Step>
      <Step n={2} title="The King guesses the Queen">
        Only the King guesses. Pick any other player. Everyone sees who was picked.
      </Step>
      <Step n={3} title="Wrong guess: swap" cards={[['A', 'police'], ['B', 'queen'], ['C', 'king'], ['D', 'thief']]}>
        A picked C, who was the Police. They swap cards, so C is now King and guesses next.
      </Step>
      <Step n={4} title="Correct guess: the Queen rules" cards={[['A', 'police'], ['B', 'king'], ['C', 'queen'], ['D', 'thief']]}>
        C picked B, the Queen. B becomes King, C becomes Queen, and the round ends.
      </Step>
      <Step n={5} title="Round end and points">
        A round ends when the Queen is found. The host can also set a guess limit, or end a round early. You score the card you hold at the end (or the card you were first dealt, if the host picks that). King 10,000 · Queen 8,000 · Prince 6,000 · Princess 5,000 · Minister 4,000 · Police 3,000 · Commander 2,000 · Thief 0.
      </Step>
    </Screen>
  );
}

export function Settings() {
  const { go, sound, vibration, serverUrl, save } = useApp();
  const [url, setUrl] = useState(serverUrl);
  const onOff = [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }];
  return (
    <Screen title="Settings" onBack={() => go('welcome')}>
      <ProfileFields />
      <Panel title="Feedback">
        <Choice label="Sound" value={sound ? 'on' : 'off'} options={onOff} onChange={(v) => save({ sound: v === 'on' })} />
        <Choice label="Vibration" value={vibration ? 'on' : 'off'} options={onOff} onChange={(v) => save({ vibration: v === 'on' })} />
      </Panel>
      <Panel title="Server">
        <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://your-server.example.com" />
        <Button label={url.trim() === serverUrl ? 'Saved' : 'Save address'} disabled={url.trim() === serverUrl} onPress={() => save({ serverUrl: url.trim(), lastRoom: null })} />
        <P muted>Everyone in a game must use the same server.</P>
      </Panel>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 18 },
  modern: { color: C.muted, fontWeight: '700', marginTop: 12 },
  logo: { color: C.gold, fontSize: 52, fontFamily: SERIF, fontWeight: '900' },
  tag: { color: C.text, fontStyle: 'italic' },
  rank: { color: C.gold, width: 26, fontSize: 16, textAlign: 'center' },
  points: { color: C.gold, fontWeight: '800', minWidth: 56, textAlign: 'right' },
});
