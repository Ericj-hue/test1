import { Image, type ImageSource } from 'expo-image';
import { router, type Href } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { alpha, c, font, gradient, noSelect, tabular, useLayout } from '@/theme';
import { haptic } from '@/services/feedback';
import { Icon, type IconName } from './Icon';

// --- Text --------------------------------------------------------------------------

type Kind = 'hero' | 'h1' | 'h2' | 'h3' | 'num' | 'body' | 'strong' | 'small' | 'label';
const KINDS: Record<Kind, TextStyle> = {
  hero: { fontFamily: font.black, fontSize: 56, lineHeight: 56, letterSpacing: -0.5, textTransform: 'uppercase' },
  h1: { fontFamily: font.black, fontSize: 36, lineHeight: 38, textTransform: 'uppercase' },
  h2: { fontFamily: font.head, fontSize: 23, lineHeight: 26, textTransform: 'uppercase', letterSpacing: 0.2 },
  h3: { fontFamily: font.head, fontSize: 18, lineHeight: 22 },
  num: { fontFamily: font.black, fontSize: 30, lineHeight: 32, ...tabular },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  strong: { fontFamily: font.strong, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.body, fontSize: 13, lineHeight: 18, color: c.dim },
  label: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: c.mute },
};
export function T({ k = 'body', color, size, style, center, ...p }: TextProps & { k?: Kind; color?: string; size?: number; center?: boolean }) {
  return <Text maxFontSizeMultiplier={1.5} accessibilityRole={k === 'h1' || k === 'h2' ? 'header' : undefined} {...p} style={[{ color: c.text }, KINDS[k], size ? { fontSize: size, lineHeight: size * 1.08 } : null, color ? { color } : null, center ? { textAlign: 'center' } : null, style]} />;
}

/** Section heading with the brand slash. */
export function Head({ children, right, sub, style }: { children: ReactNode; right?: ReactNode; sub?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 12 }, style]}>
      <View style={{ flex: 1 }}>
        <T k="h2">
          <Text style={{ color: c.orange }}>/</Text>
          {children}
        </T>
        {sub ? <T k="small">{sub}</T> : null}
      </View>
      {right}
    </View>
  );
}

// --- Layout -------------------------------------------------------------------------

export function Art({ source, style, children, fade = 'bottom', tint = c.bg, position = 'center', lazy }: { source: ImageSource | number; style?: StyleProp<ViewStyle>; children?: ReactNode; fade?: 'bottom' | 'left' | 'all' | 'none'; tint?: string; position?: string; lazy?: boolean }) {
  const g = fade === 'bottom' ? `linear-gradient(180deg, ${alpha(tint, 0.25)} 0%, ${alpha(tint, 0.1)} 35%, ${alpha(tint, 0.82)} 78%, ${tint} 100%)` : fade === 'left' ? `linear-gradient(90deg, ${alpha(tint, 0.94)} 0%, ${alpha(tint, 0.72)} 42%, ${alpha(tint, 0.08)} 100%)` : `linear-gradient(180deg, ${alpha(tint, 0.72)} 0%, ${alpha(tint, 0.82)} 100%)`;
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.bg2 }, style]}>
      {/* If the picture cannot load, the graphite surface underneath still reads well. */}
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={position as 'center'} transition={250} cachePolicy="memory-disk" priority={lazy ? 'low' : 'normal'} accessible={false} alt="" />
      {fade !== 'none' ? <View style={[StyleSheet.absoluteFill, gradient(g), { pointerEvents: 'none' }]} /> : null}
      {children}
    </View>
  );
}

const ScrollCtx = createContext<{ toTop(): void }>({ toTop() {} });
export const useScroll = () => useContext(ScrollCtx);

interface ScreenProps { title?: string; sub?: string; art?: number; artHeight?: number; artPosition?: string; tint?: string; back?: boolean; right?: ReactNode; children: ReactNode; footer?: ReactNode; hero?: ReactNode; narrow?: boolean; scroll?: boolean }
export function Screen({ title, sub, art, artHeight, artPosition, tint, back = true, right, children, footer, hero, narrow, scroll = true }: ScreenProps) {
  const ins = useSafeAreaInsets();
  const l = useLayout();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const pad = l.gutter;
  const bar = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingTop: ins.top + 6, paddingHorizontal: pad - 8, gap: 4 }}>
      {back ? <IconBtn name="back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : <View style={{ width: 8 }} />}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
  const heading = title ? (
    <View style={{ paddingHorizontal: pad, paddingTop: art ? 0 : 4, paddingBottom: 18 }}>
      <T k="h1" style={{ fontSize: l.width < 400 ? 32 : 40, lineHeight: l.width < 400 ? 34 : 42 }}>{title}</T>
      {sub ? <T k="body" color={c.dim} style={{ marginTop: 4, maxWidth: 620 }}>{sub}</T> : null}
    </View>
  ) : null;
  const body = (
    <View style={{ width: '100%', maxWidth: narrow ? 720 : undefined, alignSelf: narrow ? 'center' : undefined, flex: scroll ? undefined : 1 }}>
      {art ? (
        <Art source={art} style={{ minHeight: artHeight ?? (l.wide ? 300 : 240), justifyContent: 'space-between' }} position={artPosition} tint={c.bg}>
          {bar}
          {hero ?? heading}
        </Art>
      ) : (
        <>
          {hero && !back ? null : bar}
          {hero ?? heading}
        </>
      )}
      <View style={{ paddingHorizontal: pad, paddingBottom: 40 + (footer ? 0 : ins.bottom), gap: 26, flex: scroll ? undefined : 1 }}>{children}</View>
    </View>
  );
  return (
    <ScrollCtx.Provider value={{ toTop: () => ref.current?.scrollTo({ y: 0, animated: true }) }}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {tint ? <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(ellipse 90% 420px at 50% 0%, ${alpha(tint, 0.16)} 0%, transparent 100%)`), { pointerEvents: 'none' }]} /> : null}
        {scroll ? (
          <ScrollView ref={ref} keyboardShouldPersistTaps="handled" contentContainerStyle={{ alignItems: 'center' }} showsVerticalScrollIndicator={l.wide}>
            <View style={{ width: '100%', maxWidth: 1180 }}>{body}</View>
          </ScrollView>
        ) : (
          <View style={{ flex: 1, width: '100%', maxWidth: 1180, alignSelf: 'center' }}>{body}</View>
        )}
        {footer ? <View style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg2, paddingHorizontal: pad, paddingTop: 12, paddingBottom: 12 + ins.bottom, alignItems: 'center' }}><View style={{ width: '100%', maxWidth: 720 }}>{footer}</View></View> : null}
      </KeyboardAvoidingView>
    </ScrollCtx.Provider>
  );
}

/** Columns that wrap: one on phones, up to `max` on wide screens. */
export function Cols({ children, min = 320, gap = 14, style }: { children: ReactNode; min?: number; gap?: number; style?: StyleProp<ViewStyle> }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap, alignItems: 'stretch' }, style]}>
      {items.map((x, i) => (
        <View key={i} style={{ flexGrow: 1, flexShrink: 1, flexBasis: min, minWidth: Math.min(min, 260), maxWidth: '100%' }}>{x}</View>
      ))}
    </View>
  );
}

export function Panel({ children, style, accent, onPress, pad = 16, label, raised }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string; onPress?: () => void; pad?: number; label?: string; raised?: boolean }) {
  const inner = (hover: boolean) => [
    { backgroundColor: raised ? c.raised : c.card, borderWidth: 1, borderColor: hover ? c.lineStrong : c.line, borderRadius: 4, padding: pad, overflow: 'hidden' as const, flexGrow: 1 },
    style,
  ];
  const tick = accent ? <View style={{ position: 'absolute', left: -1, top: -1, width: 34, height: 2, backgroundColor: accent }} /> : null;
  if (!onPress) return <View style={inner(false)}>{tick}{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [...inner(!!hovered), pressed && { backgroundColor: c.raised }]}>
      {tick}
      {children}
    </Pressable>
  );
}

/** Cells joined by hairlines, like an instrument panel. */
export function Grid({ cells, min = 130 }: { cells: { label: string; value: string; sub?: string; color?: string; onPress?: () => void }[]; min?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line, borderRadius: 4, overflow: 'hidden', backgroundColor: c.line, gap: 1 }}>
      {cells.map((x) => (
        <Pressable key={x.label} disabled={!x.onPress} onPress={x.onPress} accessibilityRole={x.onPress ? 'button' : undefined} accessibilityLabel={`${x.label}: ${x.value}${x.sub ? `, ${x.sub}` : ''}`} style={({ pressed }) => ({ flexGrow: 1, flexBasis: min, backgroundColor: pressed ? c.raised : c.card, padding: 14, gap: 3 })}>
          <T k="label" numberOfLines={1}>{x.label}</T>
          <T k="num" size={27} color={x.color} numberOfLines={1} adjustsFontSizeToFit>{x.value}</T>
          {x.sub ? <T k="label" style={{ fontSize: 12 }} numberOfLines={2}>{x.sub}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function Row({ title, sub, icon, right, onPress, color, danger, last }: { title: string; sub?: string; icon?: IconName; right?: ReactNode; onPress?: () => void; color?: string; danger?: boolean; last?: boolean }) {
  const box = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, minHeight: 56, paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: last ? 0 : 1, borderColor: c.line };
  const body = (
    <>
      {icon ? <Icon name={icon} size={21} color={danger ? c.bad : (color ?? c.silver)} /> : null}
      <View style={{ flex: 1 }}>
        <T k="strong" color={danger ? c.bad : undefined}>{title}</T>
        {sub ? <T k="small">{sub}</T> : null}
      </View>
      {right ?? (onPress ? <Icon name="next" size={17} color={c.mute} /> : null)}
    </>
  );
  // A plain view, not a disabled button, so a switch inside is never announced as disabled.
  if (!onPress) return <View style={box}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${title}, ${sub}` : title} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [box, { backgroundColor: pressed || hovered ? c.raised : 'transparent' }]}>
      {body}
    </Pressable>
  );
}
export function List({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 4, overflow: 'hidden' }, style]}>{children}</View>;
}

// --- Controls ------------------------------------------------------------------------

interface BtnProps { title: string; onPress: () => void; kind?: 'main' | 'ghost' | 'soft' | 'danger'; icon?: IconName; disabled?: boolean; busy?: boolean; small?: boolean; color?: string; style?: StyleProp<ViewStyle> }
export function Btn({ title, onPress, kind = 'main', icon, disabled, busy, small, color = c.orange, style }: BtnProps) {
  const off = disabled || busy;
  const fg = kind === 'main' ? (color === c.orange ? c.onOrange : '#fff') : kind === 'danger' ? c.bad : c.text;
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { minHeight: small ? 42 : 52, paddingHorizontal: small ? 14 : 20, borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, opacity: off ? 0.45 : 1, borderWidth: 1, borderColor: kind === 'main' ? 'transparent' : kind === 'danger' ? alpha(c.bad, 0.45) : c.lineStrong },
        kind === 'main' ? [{ backgroundColor: color }, color === c.orange ? gradient(`linear-gradient(180deg, #FF9446 0%, ${c.orange} 45%, #E2570B 100%)`) : null] : { backgroundColor: kind === 'soft' ? c.raised : 'transparent' },
        (pressed || hovered) && !off ? { opacity: pressed ? 0.75 : 0.92 } : null,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={small ? 18 : 20} color={fg} width={2.2} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={[{ fontFamily: font.head, fontSize: small ? 17 : 19.5, color: fg, letterSpacing: 0.3 }, noSelect]} numberOfLines={1}>{title}</Text>
    </Pressable>
  );
}
export function IconBtn({ name, label, onPress, color = c.text, size = 22, bg, disabled, badge }: { name: IconName; label: string; onPress: () => void; color?: string; size?: number; bg?: string; disabled?: boolean; badge?: number }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: 44, height: 44, borderRadius: 4, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : pressed ? 0.6 : 1, backgroundColor: bg ?? (hovered ? c.line : 'transparent') })}>
      <Icon name={name} size={size} color={color} />
      {badge ? <View style={{ position: 'absolute', top: 6, right: 5, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: c.orange, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ fontFamily: font.strong, fontSize: 10.5, color: c.onOrange }}>{badge > 9 ? '9+' : badge}</Text></View> : null}
    </Pressable>
  );
}

export function Chips<V extends string | number>({ options, value, onChange, multi, wrap = true, color = c.orange }: { options: readonly { v: V; label: string }[]; value: V | V[] | undefined; onChange: (v: V) => void; multi?: boolean; wrap?: boolean; color?: string }) {
  const on = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);
  const row = options.map((o) => (
    <Pressable key={String(o.v)} onPress={() => { haptic('light'); onChange(o.v); }} accessibilityRole={multi ? 'checkbox' : 'radio'} aria-checked={on(o.v)} accessibilityLabel={o.label} style={({ pressed }) => ({ minHeight: 42, paddingHorizontal: 14, borderRadius: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on(o.v) ? color : c.lineStrong, backgroundColor: on(o.v) ? alpha(color.length === 7 ? color : c.orange, 0.17) : pressed ? c.raised : 'transparent' })}>
      <Text maxFontSizeMultiplier={1.3} style={[{ fontFamily: font.medium, fontSize: 14.5, color: on(o.v) ? '#fff' : c.dim }, noSelect]}>{o.label}</Text>
    </Pressable>
  ));
  return wrap ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole={multi ? undefined : 'radiogroup'}>{row}</View>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>{row}</ScrollView>
  );
}

export function Field({ label, value, onChange, placeholder, numeric, suffix, hint, error, multiline, secure, autoFocus, max, auto, onBlur, style }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; numeric?: boolean; suffix?: string; hint?: string; error?: string | null; multiline?: boolean; secure?: boolean; autoFocus?: boolean; max?: number; auto?: 'email' | 'password' | 'new-password'; onBlur?: () => void; style?: StyleProp<ViewStyle> }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <T k="label" color={c.dim}>{label}</T> : null}
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', borderWidth: 1, borderColor: error ? c.bad : focus ? c.orange : c.lineStrong, borderRadius: 4, backgroundColor: c.bg2, paddingHorizontal: 13 }}>
        <TextInput
          value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#6C6F78" accessibilityLabel={label ?? placeholder} multiline={multiline} secureTextEntry={secure} autoFocus={autoFocus} maxLength={max ?? (multiline ? 2000 : 120)}
          inputMode={numeric ? 'decimal' : auto === 'email' ? 'email' : 'text'} autoCapitalize={auto ? 'none' : 'sentences'} autoComplete={auto === 'email' ? 'email' : auto === 'password' ? 'current-password' : auto === 'new-password' ? 'new-password' : 'off'}
          onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); onBlur?.(); }} selectTextOnFocus={numeric}
          style={[{ flex: 1, minWidth: 0, color: c.text, fontFamily: numeric ? font.semi : font.body, fontSize: numeric ? 20 : 16, minHeight: multiline ? 92 : 50, paddingVertical: multiline ? 12 : 0, textAlignVertical: multiline ? 'top' : 'center' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null]}
        />
        {suffix ? <T k="small">{suffix}</T> : null}
      </View>
      {error ? <T k="small" color="#FF8A8A" accessibilityLiveRegion="polite">{error}</T> : hint ? <T k="label">{hint}</T> : null}
    </View>
  );
}
/** Number from a text field, or undefined. Accepts a comma as the decimal point. */
export const parseNum = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t);
};

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => { haptic('light'); onChange(!value); }} accessibilityRole="switch" aria-checked={value} accessibilityLabel={label} hitSlop={10} style={{ width: 52, height: 30, borderRadius: 15, backgroundColor: value ? c.orange : '#3A3D45', padding: 3 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', marginLeft: value ? 22 : 0 }} />
    </Pressable>
  );
}
export function ToggleRow({ title, sub, value, onChange, last }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return <Row title={title} sub={sub} last={last} right={<Toggle value={value} onChange={onChange} label={title} />} />;
}

/** 1–5 scale. */
export function Scale({ label, value, onChange, lo, hi, max = 5, min = 1 }: { label: string; value?: number; onChange: (v: number) => void; lo: string; hi: string; max?: number; min?: number }) {
  return (
    <View style={{ gap: 7 }}>
      <T k="strong">{label}</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => (
          <Pressable key={n} onPress={() => { haptic('light'); onChange(n); }} accessibilityRole="radio" aria-checked={value === n} accessibilityLabel={`${label} ${n} of ${max}`} style={{ flex: 1, minHeight: 46, borderRadius: 4, borderWidth: 1, borderColor: value === n ? c.orange : c.lineStrong, backgroundColor: value === n ? alpha(c.orange, 0.2) : c.bg2, alignItems: 'center', justifyContent: 'center' }}>
            <T k="num" size={18} color={value === n ? '#fff' : c.dim}>{n}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T k="label">{lo}</T>
        <T k="label">{hi}</T>
      </View>
    </View>
  );
}

// --- Feedback --------------------------------------------------------------------------

export function Bar({ value, color = c.orange, height = 5, label }: { value: number; color?: string; height?: number; label?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }} style={{ height, backgroundColor: 'rgba(255,255,255,0.09)', borderRadius: height / 2, overflow: 'hidden' }}>
      <View style={{ width: `${v * 100}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }} />
    </View>
  );
}
export function Tag({ children, color = c.silver, solid }: { children: string; color?: string; solid?: boolean }) {
  return (
    <View style={{ alignSelf: 'flex-start', borderWidth: solid ? 0 : 1, borderColor: alpha(color, 0.5), backgroundColor: solid ? color : alpha(color, 0.1), borderRadius: 3, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Text style={{ fontFamily: font.strong, fontSize: 12, color: solid ? '#0B0B0C' : color }}>{children}</Text>
    </View>
  );
}
export function Note({ children, tone = 'info', title }: { children: ReactNode; tone?: 'info' | 'warn' | 'stop' | 'good'; title?: string }) {
  const col = { info: c.silver, warn: c.warn, stop: c.bad, good: c.good }[tone];
  return (
    <View accessibilityRole={tone === 'stop' ? 'alert' : undefined} style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 4, backgroundColor: alpha(col, 0.09), borderWidth: 1, borderColor: alpha(col, 0.28) }}>
      <Icon name={tone === 'info' ? 'info' : tone === 'good' ? 'check' : 'warn'} size={20} color={col} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <T k="strong">{title}</T> : null}
        <T k="small" color={c.silver}>{children}</T>
      </View>
    </View>
  );
}
export function Empty({ icon = 'info', title, text, action, onPress }: { icon?: IconName; title: string; text: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ alignItems: 'center', padding: 28, gap: 10, borderWidth: 1, borderColor: c.line, borderRadius: 4, backgroundColor: c.bg2 }}>
      <Icon name={icon} size={34} color={c.mute} width={1.5} />
      <T k="h3" center>{title}</T>
      <T k="small" center style={{ maxWidth: 380 }}>{text}</T>
      {action && onPress ? <Btn title={action} small onPress={onPress} style={{ marginTop: 6 }} /> : null}
    </View>
  );
}
export function Loading({ text = 'Loading' }: { text?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 12 }} accessibilityRole="progressbar" accessibilityLabel={text}>
      <ActivityIndicator color={c.orange} />
      <T k="small">{text}</T>
    </View>
  );
}

let sheetN = 0;
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ins = useSafeAreaInsets();
  const { wide, height } = useLayout();
  // A native modal covers everything behind it, so the topmost open sheet shows toasts and questions itself.
  const [id] = useState(() => ++sheetN);
  useEffect(() => {
    if (!open) return;
    useUi.setState((s) => ({ sheets: [...s.sheets, id] }));
    return () => useUi.setState((s) => ({ sheets: s.sheets.filter((x) => x !== id) }));
  }, [open, id]);
  const top = useUi((s) => s.sheets[s.sheets.length - 1] === id);
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.72)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 560, maxHeight: Math.min(height * 0.9, 780), backgroundColor: c.card, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderRadius: wide ? 6 : undefined, borderWidth: 1, borderColor: c.lineStrong, paddingBottom: wide ? 0 : ins.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, paddingVertical: 6, borderBottomWidth: 1, borderColor: c.line }}>
            <T k="h2" style={{ flex: 1 }} numberOfLines={1}>{title}</T>
            <IconBtn name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 18, gap: 16 }}>{children}</ScrollView>
          {footer ? <View style={{ padding: 14, borderTopWidth: 1, borderColor: c.line }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
      {top ? <><ToastView /><AskView /></> : null}
    </Modal>
  );
}

interface Ask { title: string; text?: string; ok: string; danger?: boolean; resolve: (v: boolean) => void }
interface UiState { toast: { text: string; tone: 'good' | 'bad' | 'info'; n: number } | null; ask: Ask | null; sheets: number[] }
export const useUi = create<UiState>(() => ({ toast: null, ask: null, sheets: [] }));
let n = 0;
export const toast = (text: string, tone: 'good' | 'bad' | 'info' = 'good') => useUi.setState({ toast: { text, tone, n: ++n } });
export const confirm = (title: string, text: string | undefined, ok: string, danger = false) => new Promise<boolean>((resolve) => useUi.setState({ ask: { title, text, ok, danger, resolve } }));

function ToastView() {
  const ins = useSafeAreaInsets();
  const t = useUi((s) => s.toast);
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!t) return;
    const s = Animated.sequence([Animated.timing(a, { toValue: 1, duration: 160, useNativeDriver: true }), Animated.delay(2600), Animated.timing(a, { toValue: 0, duration: 220, useNativeDriver: true })]);
    s.start(({ finished }) => finished && useUi.setState({ toast: null }));
    return () => s.stop();
  }, [t, a]);
  if (!t) return null;
  return (
    <Animated.View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 16, right: 16, bottom: ins.bottom + 84, alignItems: 'center', opacity: a, pointerEvents: 'none', transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: c.raised, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 4, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 480 }}>
        <Icon name={t.tone === 'bad' ? 'warn' : t.tone === 'info' ? 'info' : 'check'} size={18} color={t.tone === 'bad' ? c.bad : t.tone === 'info' ? c.silver : c.good} />
        <T k="body" style={{ flexShrink: 1 }}>{t.text}</T>
      </View>
    </Animated.View>
  );
}

/** The question card. Inside a sheet it is a plain overlay; on its own it needs its own modal. */
function AskView({ own }: { own?: boolean }) {
  const ask = useUi((s) => s.ask);
  const close = (v: boolean) => {
    ask?.resolve(v);
    useUi.setState({ ask: null });
  };
  const body = (
    <View style={[{ backgroundColor: 'rgba(0,0,0,0.76)', alignItems: 'center', justifyContent: 'center', padding: 24 }, own ? { flex: 1 } : StyleSheet.absoluteFill]}>
      <View accessibilityRole="alert" accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, backgroundColor: c.card, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 6, padding: 20, gap: 10 }}>
        <T k="h2">{ask?.title}</T>
        {ask?.text ? <T k="body" color={c.dim}>{ask.text}</T> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Btn title="Cancel" kind="ghost" onPress={() => close(false)} style={{ flex: 1 }} />
          <Btn title={ask?.ok ?? 'OK'} color={ask?.danger ? '#C92A2A' : c.orange} onPress={() => close(true)} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
  if (own) return <Modal visible={!!ask} transparent animationType="fade" onRequestClose={() => close(false)}>{body}</Modal>;
  return ask ? body : null;
}

export function Overlays() {
  const covered = useUi((s) => s.sheets.length > 0);
  if (covered) return null;
  return (
    <>
      <ToastView />
      <AskView own />
    </>
  );
}

/** Counts up to a number once, unless animations are reduced. */
export function CountUp({ to, format, style, k = 'num', size, color, run = true }: { to: number; format: (n: number) => string; style?: StyleProp<TextStyle>; k?: Kind; size?: number; color?: string; run?: boolean }) {
  const [v, setV] = useState(run ? to * 0.6 : to);
  const from = useRef(run ? to * 0.6 : to);
  useEffect(() => {
    if (!run) return;
    const a = from.current;
    const t0 = Date.now();
    let id = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / 700);
      const e = 1 - (1 - p) ** 3;
      from.current = a + (to - a) * e;
      setV(from.current);
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [to, run]);
  return <T k={k} size={size} color={color} style={style} accessibilityLabel={format(to)} numberOfLines={1} adjustsFontSizeToFit>{format(run ? v : to)}</T>;
}

export const go = (href: string) => router.push(href as Href);
