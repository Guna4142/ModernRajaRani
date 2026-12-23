import { ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AVATARS, C, SERIF } from '../theme';
import { play } from '../feedback';

export function Screen({ title, onBack, children, footer }: { title?: string; onBack?: () => void; children: ReactNode; footer?: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={[s.screen, { paddingTop: inset.top }]}>
      {title && (
        <View style={s.header}>
          {onBack ? (
            <Pressable onPress={onBack} hitSlop={12} style={s.back} accessibilityRole="button" accessibilityLabel="Back">
              <Text style={s.backText}>‹</Text>
            </Pressable>
          ) : <View style={s.back} />}
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          <View style={s.back} />
        </View>
      )}
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: 24 + (footer ? 0 : inset.bottom) }]} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer && <View style={[s.footer, { paddingBottom: 10 + inset.bottom }]}>{footer}</View>}
    </View>
  );
}

export function Button({ label, onPress, kind = 'gold', disabled, busy, small }: {
  label: string; onPress: () => void; kind?: 'gold' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean; small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" disabled={disabled || busy}
      onPress={() => { play('tap'); onPress(); }}
      style={({ pressed }) => [s.btn, small && s.btnSmall, s[kind], (disabled || busy) && s.off, pressed && s.pressed]}
    >
      {busy ? <ActivityIndicator color={kind === 'gold' ? C.bg : C.gold} />
        : <Text style={[s.btnText, small && { fontSize: 13 }, kind !== 'gold' && { color: C.text }]}>{label}</Text>}
    </Pressable>
  );
}

export const Panel = ({ children, title }: { children: ReactNode; title?: string }) => (
  <View style={s.panel}>{title && <Text style={s.h2}>{title}</Text>}{children}</View>
);
export const P = ({ children, muted, center }: { children: ReactNode; muted?: boolean; center?: boolean }) => (
  <Text style={[s.p, muted && { color: C.muted }, center && { textAlign: 'center' }]}>{children}</Text>
);

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={C.goldDim} autoCorrect={false} {...props} style={[s.input, props.style]} />
    </View>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.chips}>
        {options.map((o) => (
          <Pressable key={o.value} disabled={disabled} onPress={() => onChange(o.value)} accessibilityRole="button"
            accessibilityLabel={`${label}: ${o.label}`} style={[s.chip, value === o.value && s.chipOn]}>
            <Text style={[s.chipText, value === o.value && { color: C.bg }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={s.row}>
      <Text style={[s.label, { flex: 1 }]}>{label}</Text>
      <Button small kind="ghost" label="−" disabled={value <= min} onPress={() => onChange(value - 1)} />
      <Text style={s.stepValue}>{value}</Text>
      <Button small kind="ghost" label="+" disabled={value >= max} onPress={() => onChange(value + 1)} />
    </View>
  );
}

export const Avatar = ({ index, size = 40, ring }: { index: number; size?: number; ring?: string }) => (
  <View style={{ width: size, height: size, borderRadius: size, backgroundColor: C.blue, borderWidth: 2, borderColor: ring ?? C.goldDim, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontSize: size * 0.52 }}>{AVATARS[index % AVATARS.length]}</Text>
  </View>
);

export function Dialog({ visible, title, children }: { visible: boolean; title: string; children: ReactNode }) {
  return (
    <Modal transparent visible={visible} animationType="fade">
      <View style={s.scrim}><View style={[s.panel, s.dialog]}><Text style={s.h2}>{title}</Text>{children}</View></View>
    </Modal>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: C.goldDim },
  back: { width: 34 }, backText: { color: C.gold, fontSize: 34, lineHeight: 36 },
  title: { flex: 1, textAlign: 'center', color: C.gold, fontSize: 20, fontFamily: SERIF, fontWeight: '700' },
  body: { padding: 16, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: 1, borderColor: C.goldDim, width: '100%', maxWidth: 520, alignSelf: 'center' },
  btn: { borderRadius: 12, minHeight: 48, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnSmall: { minHeight: 36, minWidth: 36, paddingHorizontal: 10 },
  gold: { backgroundColor: C.gold, borderColor: '#ffe29a' }, ghost: { backgroundColor: C.panel, borderColor: C.goldDim },
  danger: { backgroundColor: C.maroon, borderColor: C.bad }, off: { opacity: 0.4 }, pressed: { transform: [{ scale: 0.97 }] },
  btnText: { color: C.bg, fontWeight: '800', fontSize: 16 },
  panel: { backgroundColor: C.panel, borderRadius: 16, borderWidth: 1, borderColor: C.goldDim, padding: 14, gap: 10 },
  h2: { color: C.gold, fontSize: 17, fontFamily: SERIF, fontWeight: '700' },
  p: { color: C.text, fontSize: 15, lineHeight: 21 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: C.bg, color: C.text, borderWidth: 1, borderColor: C.goldDim, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: C.goldDim },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold }, chipText: { color: C.text, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepValue: { color: C.text, fontSize: 18, fontWeight: '700', minWidth: 30, textAlign: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(8,3,18,0.8)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, borderColor: C.gold },
});
