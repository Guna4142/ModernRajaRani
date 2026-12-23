import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
import { MIN_PLAYERS } from '../../../shared/src/characters';
import type { CharacterDef } from '../../../shared/src/types';
import { CharacterEditor, SettingsForm, characterProblem } from '../components/config';
import { Avatar, Button, Dialog, P, Panel, Screen, s } from '../components/ui';
import { leaveRoom, myId, useApp } from '../state/store';
import { C } from '../theme';

export default function Lobby() {
  const { room, send, busy, set } = useApp();
  const [panel, setPanel] = useState<'settings' | 'characters' | null>(null);
  const [draft, setDraft] = useState<CharacterDef[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<null | 'close' | 'leave'>(null);
  const r = room!;
  const me = myId();
  const host = r.hostId === me;
  const n = r.players.length;
  const online = r.players.filter((p) => p.connected).length;
  const cardProblem = r.customCharacters && n >= MIN_PLAYERS ? characterProblem(r.customCharacters, n) : null;
  const waiting = n < MIN_PLAYERS ? `Need ${MIN_PLAYERS - n} more player${MIN_PLAYERS - n > 1 ? 's' : ''}`
    : online < n ? 'Waiting for someone to reconnect' : cardProblem;
  const invite = `Join my Modern Raja Rani game! Room code: ${r.code}`;
  const whatsapp = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(invite)}`).catch(() => set({ error: 'Could not open WhatsApp.' }));

  return (
    <Screen title="Waiting Lobby" footer={
      <>
        {host
          ? <Button label={waiting ?? 'Start Game'} disabled={!!waiting} busy={busy} onPress={() => send('game:start')} />
          : <P muted center>Waiting for the host to start…</P>}
        {host
          ? <Button kind="danger" small label="Close room" onPress={() => setConfirm('close')} />
          : <Button kind="ghost" small label="Leave room" onPress={() => setConfirm('leave')} />}
      </>
    }>
      <Panel>
        <P muted center>ROOM CODE</P>
        <Text selectable style={{ color: C.gold, fontSize: 44, fontWeight: '900', letterSpacing: 8, textAlign: 'center' }}>{r.code}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Button small kind="ghost" label={copied ? 'Copied ✓' : 'Copy'} onPress={() => { Clipboard.setStringAsync(r.code).then(() => setCopied(true)).catch(() => {}); }} />
          <Button small kind="ghost" label="Share" onPress={() => { Share.share({ message: invite }).catch(whatsapp); }} />
          <Button small kind="ghost" label="WhatsApp" onPress={whatsapp} />
        </View>
      </Panel>
      <Panel title={`Players ${n}/${r.settings.maxPlayers} · ${online} online`}>
        {r.players.map((p) => (
          <View key={p.id} style={s.row}>
            <Avatar index={p.avatar} />
            <Text style={[s.p, { flex: 1, fontWeight: '700' }]}>{p.name}{p.id === me ? ' (you)' : ''}</Text>
            {p.isHost && <Text style={{ color: C.gold }}>👑 Host</Text>}
            <Text style={{ color: p.connected ? C.ok : C.bad, fontSize: 12 }}>{p.connected ? '● Online' : '● Offline'}</Text>
            {host && p.id !== me && <Button small kind="danger" label="Remove" onPress={() => send('room:kick', { playerId: p.id })} />}
          </View>
        ))}
      </Panel>
      <P muted center>
        {r.settings.totalRounds} round(s) · {r.settings.endCondition === 'guesses' ? `up to ${r.settings.guessLimit} guesses a round` : 'no guess limit'} · ends when the Queen is found · score {r.settings.scoringMode === 'final' ? 'final cards' : 'first dealt cards'}
      </P>
      {host && (
        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
          <Button small kind="ghost" label="Game settings" onPress={() => setPanel(panel === 'settings' ? null : 'settings')} />
          <Button small kind="ghost" label="Characters" onPress={() => { setDraft(r.customCharacters); setPanel(panel === 'characters' ? null : 'characters'); }} />
        </View>
      )}
      {host && panel === 'settings' && <SettingsForm value={r.settings} onChange={(patch) => send('room:settings', { settings: patch })} />}
      {host && panel === 'characters' && (
        <>
          <CharacterEditor list={draft} players={Math.max(n, MIN_PLAYERS)} onChange={setDraft} />
          <Button label="Save characters" disabled={!!draft && !!characterProblem(draft, Math.max(n, MIN_PLAYERS))}
            onPress={async () => { if (await send('room:characters', { characters: draft })) setPanel(null); }} />
        </>
      )}
      <Dialog visible={!!confirm} title={confirm === 'close' ? 'Close this room?' : 'Leave this room?'}>
        <Button kind="danger" label={confirm === 'close' ? 'Close room' : 'Leave'} onPress={async () => {
          if (confirm === 'leave') return leaveRoom();
          if (await send('room:close')) useApp.getState().reset();
        }} />
        <Button kind="ghost" label="Stay" onPress={() => setConfirm(null)} />
      </Dialog>
    </Screen>
  );
}
