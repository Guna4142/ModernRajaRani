// Game settings and the character editor, used when creating a room and in the lobby.
import { Pressable, Text, TextInput, View } from 'react-native';
import { MODE_PRESETS, PREDEFINED, MAX_PLAYERS, MIN_PLAYERS, defaultCharacters } from '../../../shared/src/characters';
import type { CharacterDef, Settings } from '../../../shared/src/types';
import { C } from '../theme';
import Art from './Art';
import { Button, Choice, P, Panel, Stepper, s } from './ui';

export function SettingsForm({ value, onChange }: { value: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const rule = (patch: Partial<Settings>) => onChange({ ...patch, gameMode: 'custom' });
  return (
    <Panel title="Game settings">
      <Stepper label="Maximum players" value={value.maxPlayers} min={MIN_PLAYERS} max={MAX_PLAYERS} onChange={(v) => onChange({ maxPlayers: v })} />
      <Stepper label="Number of rounds" value={value.totalRounds} min={1} max={20} onChange={(v) => onChange({ totalRounds: v })} />
      <Choice label="Game mode" value={value.gameMode}
        options={[{ value: 'classic', label: 'Classic' }, { value: 'showdown', label: 'Showdown' }, { value: 'custom', label: 'Custom' }]}
        onChange={(m) => onChange(m === 'custom' ? { gameMode: m } : { ...MODE_PRESETS[m], gameMode: m })} />
      <Choice label="Round ends" value={value.endCondition}
        options={[{ value: 'guesses', label: 'N guesses or Queen found' }, { value: 'first_correct', label: 'Only when Queen found' }]}
        onChange={(v) => rule({ endCondition: v })} />
      {value.endCondition === 'guesses' && <Stepper label="Guesses per round" value={value.guessLimit} min={1} max={100} onChange={(v) => rule({ guessLimit: v })} />}
      <Choice label="Scoring" value={value.scoringMode}
        options={[{ value: 'final', label: 'Final cards' }, { value: 'initial', label: 'First dealt cards' }]}
        onChange={(v) => onChange({ scoringMode: v })} />
    </Panel>
  );
}

export function characterProblem(list: CharacterDef[], players: number): string | null {
  if (list.length !== players) return `${list.length} cards for ${players} players. Add or remove cards to match.`;
  const names = list.map((c) => c.name.trim().toLowerCase());
  if (names.some((n) => !n)) return 'Every character needs a name.';
  if (new Set(names).size !== names.length) return 'Character names must be different.';
  return null;
}

export function CharacterEditor({ list, players, onChange }: { list: CharacterDef[] | null; players: number; onChange: (l: CharacterDef[] | null) => void }) {
  const items = list ?? defaultCharacters(players);
  const edit = (i: number, patch: Partial<CharacterDef>) => onChange(items.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const unused = PREDEFINED.filter((p) => p.kind === 'other' && !items.some((c) => c.id === p.id || c.name.toLowerCase() === p.name.toLowerCase()));
  const full = items.length >= MAX_PLAYERS;
  const problem = characterProblem(items, players);
  return (
    <Panel title={`Characters and points (${items.length}/${players})`}>
      {items.map((c, i) => (
        <View key={c.id} style={[s.row, { gap: 6 }]}>
          <Art art={c.art} size={34} />
          <TextInput accessibilityLabel={`Name of card ${i + 1}`} value={c.name} maxLength={20}
            onChangeText={(name) => edit(i, { name })} style={[s.input, { flex: 1, minWidth: 0, paddingVertical: 6, fontSize: 14 }]} />
          <TextInput accessibilityLabel={`Points of ${c.name}`} value={String(c.points)} keyboardType="number-pad" maxLength={7}
            onChangeText={(t) => edit(i, { points: Number(t.replace(/\D/g, '')) })} style={[s.input, { width: 68, paddingHorizontal: 6, paddingVertical: 6, fontSize: 14 }]} />
          <Icon label="▲" name={`Move ${c.name} up`} off={i === 0} onPress={() => move(i, -1)} />
          <Icon label="▼" name={`Move ${c.name} down`} off={i === items.length - 1} onPress={() => move(i, 1)} />
          <Icon label="✕" name={`Remove ${c.name}`} off={c.kind !== 'other'} onPress={() => onChange(items.filter((_, j) => j !== i))} />
        </View>
      ))}
      {problem && <Text style={{ color: C.bad }}>{problem}</Text>}
      {!full && (
        <View style={s.chips}>
          {unused.map((p) => (
            <Button key={p.id} small kind="ghost" label={`+ ${p.name}`} onPress={() => onChange([...items, { ...p }])} />
          ))}
          <Button small kind="ghost" label="+ Custom" onPress={() => {
            let n = 1;
            while (items.some((c) => c.name === `Character ${n}`)) n++;
            onChange([...items, { id: `custom-${Date.now().toString(36)}`, name: `Character ${n}`, points: 1000, kind: 'other', art: 'custom' }]);
          }} />
        </View>
      )}
      <Button small kind="ghost" label="Restore defaults" onPress={() => onChange(null)} />
      <P muted>King and Queen are always in the deck. You can rename them but not remove them.</P>
    </Panel>
  );
}

const Icon = ({ label, name, off, onPress }: { label: string; name: string; off: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={off} onPress={onPress} hitSlop={4} style={{ padding: 3, opacity: off ? 0.2 : 1 }}>
    <Text style={{ color: C.gold, fontSize: 14 }}>{label}</Text>
  </Pressable>
);
