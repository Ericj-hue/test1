import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

import { color, radius, space, type } from '@/theme';

import { Icon, type IconName } from './Icon';

/* ------------------------------------------------------------------ text */

export function T({ v = 'body', style, children, numberOfLines, selectable }: { v?: keyof typeof type; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; selectable?: boolean }) {
  return (
    <Text style={[type[v], style]} numberOfLines={numberOfLines} selectable={selectable}>
      {children}
    </Text>
  );
}

/* ------------------------------------------------------------ backgrounds */

/** Fine measurement grid behind screens. */
export function PrecisionGrid({ opacity = 1 }: { opacity?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="minor" width={16} height={16} patternUnits="userSpaceOnUse">
            <Line x1={0} y1={0} x2={16} y2={0} stroke={color.grid} strokeWidth={0.5} />
            <Line x1={0} y1={0} x2={0} y2={16} stroke={color.grid} strokeWidth={0.5} />
          </Pattern>
          <Pattern id="major" width={80} height={80} patternUnits="userSpaceOnUse">
            <Rect width={80} height={80} fill="url(#minor)" />
            <Line x1={0} y1={0} x2={80} y2={0} stroke={color.grid} strokeWidth={1} />
            <Line x1={0} y1={0} x2={0} y2={80} stroke={color.grid} strokeWidth={1} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#major)" />
      </Svg>
    </View>
  );
}

/* ---------------------------------------------------------------- screen */

export function Screen({
  title,
  label,
  children,
  back,
  right,
  scroll = true,
  grid = true,
  padded = true,
}: {
  title?: string;
  label?: string;
  children: ReactNode;
  back?: boolean;
  right?: ReactNode;
  scroll?: boolean;
  grid?: boolean;
  padded?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const header = (title || back || right) && (
    <View style={styles.header}>
      {back && (
        <IconButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      )}
      <View style={{ flex: 1 }}>
        {label ? <T v="label" style={{ color: color.cyan }}>{label}</T> : null}
        {title ? <T v="title" numberOfLines={2}>{title}</T> : null}
      </View>
      {right}
    </View>
  );
  const body = (
    <View style={[padded && { paddingHorizontal: space.lg }, { gap: space.lg, paddingBottom: space.xxl + insets.bottom }]}>
      {header}
      {children}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: color.obsidian, paddingTop: insets.top }}>
      {grid && <PrecisionGrid />}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: space.md }}>
          <View style={styles.maxWidth}>{body}</View>
        </ScrollView>
      ) : (
        <View style={[styles.maxWidth, { flex: 1, paddingTop: space.md }]}>{body}</View>
      )}
    </View>
  );
}

/* ----------------------------------------------------------------- panels */

export function Panel({
  label,
  title,
  action,
  children,
  style,
  onPress,
  accent,
}: {
  label?: string;
  title?: string;
  action?: ReactNode;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accent?: string;
}) {
  const content = (
    <>
      {accent && <View style={[styles.accent, { backgroundColor: accent }]} />}
      {(label || title || action) && (
        <View style={styles.panelHead}>
          <View style={{ flex: 1, gap: 2 }}>
            {label ? <T v="label">{label}</T> : null}
            {title ? <T v="heading">{title}</T> : null}
          </View>
          {action}
        </View>
      )}
      {children}
    </>
  );
  if (onPress)
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.panel, pressed && styles.pressed, style]}>
        {content}
      </Pressable>
    );
  return <View style={[styles.panel, style]}>{content}</View>;
}

export function Metric({ label, value, unit, sub, tone, align = 'left', small }: { label: string; value: string; unit?: string; sub?: string; tone?: string; align?: 'left' | 'center'; small?: boolean }) {
  return (
    <View style={{ gap: 2, alignItems: align === 'center' ? 'center' : 'flex-start', minWidth: 0 }}>
      <T v="label" numberOfLines={1}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <T v={small ? 'metricSmall' : 'metric'} style={tone ? { color: tone } : undefined}>{value}</T>
        {unit ? <T v="small">{unit}</T> : null}
      </View>
      {sub ? <T v="small" numberOfLines={2}>{sub}</T> : null}
    </View>
  );
}

export function MetricRow({ children }: { children: ReactNode }) {
  return <View style={styles.metricRow}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: color.line }} />;
}

export function Note({ children, tone = 'info', title }: { children: ReactNode; tone?: 'info' | 'warning' | 'limit'; title?: string }) {
  const c = tone === 'warning' ? color.warning : tone === 'limit' ? color.ice : color.cyan;
  return (
    <View style={[styles.note, { borderLeftColor: c, backgroundColor: tone === 'warning' ? color.warningSoft : color.glass }]}>
      {title ? <T v="label" style={{ color: c }}>{title}</T> : null}
      {typeof children === 'string' ? <T v="small" style={{ color: color.textDim }}>{children}</T> : children}
    </View>
  );
}

export function Expandable({ title, children, initiallyOpen = false }: { title: string; children: ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={{ gap: space.sm }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.expandHead}>
        <T v="label" style={{ color: color.ice }}>{title}</T>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron" size={14} tint={color.ice} />
        </View>
      </Pressable>
      {open && children}
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={28} tint={color.ice} />
      <T v="heading" style={{ textAlign: 'center' }}>{title}</T>
      <T v="small" style={{ textAlign: 'center' }}>{body}</T>
      {action}
    </View>
  );
}

export function Badge({ text, tone = color.cyan }: { text: string; tone?: string }) {
  return (
    <View style={[styles.badge, { borderColor: tone }]}>
      <T v="label" style={{ color: tone, fontSize: 10, letterSpacing: 1 }}>{text}</T>
    </View>
  );
}

export function ConfidenceBadge({ level }: { level: 'high' | 'medium' | 'low' | 'none' }) {
  const map = { high: [color.success, 'High confidence'], medium: [color.ice, 'Medium confidence'], low: [color.warning, 'Low confidence'], none: [color.textMuted, 'Not measured'] } as const;
  return <Badge text={map[level][1]} tone={map[level][0]} />;
}

/** Tag that separates estimates from measurements everywhere they appear. */
export function EstimateTag({ kind }: { kind: 'estimate' | 'measured' | 'entered' | '2d' }) {
  const map = { estimate: ['Estimate', color.ice], measured: ['Measured', color.success], entered: ['Entered', color.titanium], '2d': ['2D estimate', color.violet] } as const;
  return <Badge text={map[kind][0]} tone={map[kind][1]} />;
}

/* ----------------------------------------------------------------- inputs */

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'primary' ? color.cyan : variant === 'secondary' ? color.graphiteRaised : variant === 'danger' ? color.dangerSoft : 'transparent';
  const fg = variant === 'primary' ? color.obsidian : variant === 'danger' ? color.danger : color.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, borderColor: variant === 'secondary' || variant === 'ghost' ? color.lineStrong : 'transparent' },
        variant === 'ghost' && { borderWidth: 0 },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 },
        style,
      ]}>
      {icon && <Icon name={icon} size={small ? 16 : 18} tint={fg} strokeWidth={2} />}
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, tint = color.text, size = 20 }: { icon: IconName; label: string; onPress: () => void; tint?: string; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
      <Icon name={icon} size={size} tint={tint} />
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      {label ? <T v="label">{label}</T> : null}
      <View style={styles.segmented} accessibilityRole="tablist">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => onChange(o.value)} style={[styles.segment, active && styles.segmentActive]}>
              <Text numberOfLines={1} style={{ color: active ? color.text : color.textMuted, fontWeight: '600', fontSize: 13 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Chips<T extends string>({ options, selected, onToggle, label, hint }: { options: { value: T; label: string }[]; selected: T[]; onToggle: (v: T) => void; label?: string; hint?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      {label ? <T v="label">{label}</T> : null}
      {hint ? <T v="small">{hint}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <Pressable key={o.value} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onToggle(o.value)} style={[styles.chip, on && styles.chipOn]}>
              <Text style={{ color: on ? color.cyan : color.textDim, fontSize: 13, fontWeight: '600' }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Field({ label, hint, unit, style, ...props }: TextInputProps & { label: string; hint?: string; unit?: string }) {
  return (
    <View style={[{ gap: space.xs }, style as StyleProp<ViewStyle>]}>
      {label ? <T v="label">{label}</T> : null}
      <View style={styles.inputWrap}>
        <TextInput placeholderTextColor={color.textMuted} style={styles.input} accessibilityLabel={label} {...props} />
        {unit ? <T v="small" style={{ paddingRight: space.md }}>{unit}</T> : null}
      </View>
      {hint ? <T v="small">{hint}</T> : null}
    </View>
  );
}

/** Numeric text field that keeps the raw text while typing. */
export function NumberField({ value, onChange, ...rest }: Omit<TextInputProps, 'value' | 'onChange'> & { label: string; hint?: string; unit?: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value != null && Number.isFinite(value) ? String(value) : '');
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    const parsed = parseFloat(text.replace(',', '.'));
    if (value !== parsed) setText(value != null && Number.isFinite(value) ? String(value) : '');
  }
  return (
    <Field
      keyboardType="decimal-pad"
      inputMode="decimal"
      value={text}
      onChangeText={(t) => {
        setText(t);
        const n = parseFloat(t.replace(',', '.'));
        const next = Number.isFinite(n) ? n : undefined;
        setLast(next);
        onChange(next);
      }}
      {...rest}
    />
  );
}

export function ListRow({ title, subtitle, right, onPress, icon }: { title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {icon && (
        <View style={styles.rowIcon}>
          <Icon name={icon} size={18} tint={color.ice} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="heading" numberOfLines={1} style={{ fontSize: 15 }}>{title}</T>
        {subtitle ? <T v="small" numberOfLines={2}>{subtitle}</T> : null}
      </View>
      {right}
      {onPress && <Icon name="chevron" size={16} tint={color.textMuted} />}
    </Pressable>
  );
}

export function Row({ children, gap = space.md, wrap, style }: { children: ReactNode; gap?: number; wrap?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

/** Simple table for rep comparisons and reports. */
export function Table({ head, rows, highlight }: { head: string[]; rows: (string | number)[][]; highlight?: (row: number, col: number) => string | undefined }) {
  // Size each column to its longest entry so words never break mid-word.
  const widths = head.map((h, i) => {
    const longest = Math.max(h.length * 8.5, ...rows.map((r) => String(r[i] ?? '').length * 8.2));
    return Math.min(170, Math.max(i === 0 ? 36 : 56, Math.ceil(longest) + 14));
  });
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        <View style={[styles.tr, { borderBottomColor: color.lineStrong }]}>
          {head.map((h, i) => (
            <T key={i} v="label" style={[styles.td, { width: widths[i] }]}>{h}</T>
          ))}
        </View>
        {rows.map((r, ri) => (
          <View key={ri} style={styles.tr}>
            {r.map((c, ci) => (
              <Text key={ci} style={[styles.td, styles.tdText, { width: widths[ci], color: highlight?.(ri, ci) ?? color.text }]}>{c}</Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  maxWidth: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  panel: {
    backgroundColor: color.panel,
    borderColor: color.line,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 2 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pressed: { opacity: 0.7 },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, rowGap: space.md, justifyContent: 'space-between' },
  note: { borderLeftWidth: 2, paddingVertical: space.sm, paddingHorizontal: space.md, gap: 4, borderRadius: 4 },
  expandHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.xs },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg },
  badge: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' },
  button: { minHeight: 46, borderRadius: radius.sm, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, borderWidth: 1 },
  buttonSmall: { minHeight: 36, paddingHorizontal: space.md },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  segmented: { flexDirection: 'row', backgroundColor: color.graphite, borderRadius: radius.sm, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  segment: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 4, paddingHorizontal: 6 },
  segmentActive: { backgroundColor: color.graphiteRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: color.lineStrong },
  chip: { minHeight: 34, paddingHorizontal: space.md, borderRadius: 17, borderWidth: 1, borderColor: color.line, justifyContent: 'center', backgroundColor: color.graphite },
  chipOn: { borderColor: color.cyan, backgroundColor: color.cyanSoft },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.graphite, borderRadius: radius.sm, borderWidth: 1, borderColor: color.line },
  input: { flex: 1, minHeight: 44, paddingHorizontal: space.md, color: color.text, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 52 },
  rowIcon: { width: 36, height: 36, borderRadius: 8, backgroundColor: color.blueSoft, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line, paddingVertical: 8 },
  td: { paddingRight: 8 },
  tdText: { fontSize: 14, fontVariant: ['tabular-nums'], fontWeight: '600' },
});
