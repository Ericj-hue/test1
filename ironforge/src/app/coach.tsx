import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextStyle } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { art } from '@/art';
import { Icon } from '@/components/Icon';
import { Art, Btn, Chips, confirm, go, IconBtn, List, Note, Panel, Row, T, toast } from '@/components/ui';
import { answer, cloudContext, fmt, insights, LIFT_NAME, LIFTS, makeId, report, r1, suggestWeight, SUGGESTED, type CoachMessage, nowMs } from '@/engine';
import { askCloud, client, useAccount } from '@/services/account';
import { get, setPrefs, useData, usePrefs, useUnit } from '@/store';
import { alpha, c, font, useLayout } from '@/theme';

const TONE = { good: c.good, info: c.silver, warn: c.warn, stop: c.bad };

export default function Coach() {
  const d = useData();
  const u = useUnit();
  const pr = usePrefs();
  const user = useAccount((s) => s.user);
  const ins = useSafeAreaInsets();
  const { wide, gutter } = useLayout();
  const [tab, setTab] = useState<'chat' | 'insights' | 'week' | 'month'>('insights');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const msgs = Object.values(d.db.coach).sort((a, b) => a.date - b.date);
  const cloud = !!client && !!user && pr.privacy.coachCloud;
  useEffect(() => {
    if (tab === 'chat') setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs.length, busy, tab]);

  const say = (m: Omit<CoachMessage, 'id' | 'modifiedAt'>) => get().put('coach', { ...m, id: makeId(), modifiedAt: 0 });
  const ask = async (q: string) => {
    const s = q.trim();
    if (!s || busy) return;
    setText('');
    setTab('chat');
    const history = msgs.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    say({ role: 'user', text: s, date: nowMs() });
    if (cloud) {
      setBusy(true);
      try {
        say({ role: 'coach', text: await askCloud(s, cloudContext(d), history), date: nowMs(), source: 'claude' });
        setBusy(false);
        return;
      } catch (e) {
        toast(`${(e as Error).message} Answering on the device.`, 'info');
      }
      setBusy(false);
    }
    const a = answer(d, s);
    say({ role: 'coach', text: a.text, date: nowMs() + 1, source: 'device', evidence: a.evidence });
  };
  const list = insights(d);
  const main = d.profile?.style?.squat === 'high' ? 'squat-high' : 'squat-low';
  const weights = ([[main, 'squat'], ['bench-comp', 'bench'], [d.profile?.style?.deadlift === 'sumo' ? 'dead-sumo' : 'dead-conv', 'deadlift']] as const).map(([id, l]) => ({ l, s: suggestWeight(d, id, 5) }));
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Art source={wide ? art.coach : art.coachTall} fade="bottom" style={{ paddingTop: ins.top + 6, paddingBottom: 12, minHeight: tab === 'chat' && !wide ? 120 : 230, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', paddingHorizontal: gutter - 8 }}><IconBtn name="back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /><View style={{ flex: 1 }} />{msgs.length ? <IconBtn name="trash" label="Clear conversation" onPress={() => void confirm('Clear the conversation?', 'Your training data is not affected.', 'Clear', true).then((ok) => ok && msgs.forEach((m) => get().remove('coach', m.id)))} /> : null}</View>
        <View style={{ paddingHorizontal: gutter, gap: 10, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
          <T k="h1">Coach</T>
          {tab !== 'chat' || wide ? <T k="small" color={c.silver}>{cloud ? 'Claude, working from a summary of your log.' : 'On-device analysis of your own log. Nothing is sent anywhere.'}</T> : null}
          <Chips wrap={false} options={[{ v: 'insights', label: 'Insights' }, { v: 'chat', label: 'Ask' }, { v: 'week', label: 'Weekly report' }, { v: 'month', label: 'Monthly report' }]} value={tab} onChange={setTab} />
        </View>
      </Art>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: gutter, gap: 14, width: '100%', maxWidth: 900, alignSelf: 'center', paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {tab === 'insights' ? (
          <>
            {list.map((i) => (
              <Panel key={i.id} onPress={i.link ? () => go(i.link!) : undefined} label={i.title} style={{ borderLeftWidth: 3, borderLeftColor: TONE[i.tone], gap: 4 }}>
                <T k="h3">{i.title}</T>
                <T k="body" color={c.silver}>{i.text}</T>
                {i.evidence.map((e) => <T key={e} k="label">{e}</T>)}
              </Panel>
            ))}
            {!list.length ? <Panel><T k="h3">Nothing stands out</T><T k="small">Your recent training shows no clear change worth flagging.</T></Panel> : null}
            <T k="h2" style={{ marginTop: 8 }}>Working weights for 5 reps</T>
            <List>{weights.map((w, i) => <Row key={w.l} icon={w.l} title={LIFT_NAME[w.l]} sub={w.s ? `${w.s.why}${w.s.caution ? ` ${w.s.caution}` : ''}` : 'Needs two recent sets of 1–12 reps'} right={<T k="num" size={22}>{w.s ? fmt(w.s.kg, u) : '–'}</T>} last={i === 2} />)}</List>
            <T k="label">Estimates with about two reps in reserve. If warm-ups feel heavy, take less.</T>
            {!cloud ? (
              <Panel style={{ gap: 8 }}>
                <T k="h3">Cloud coach</T>
                <T k="small">{!client ? 'This build is not connected to a server, so the coach runs on your device.' : !user ? 'Sign in to have Claude answer from a summary of your log. Names, notes and photos are never included.' : 'Let Claude answer from a summary of your log. Names, notes and photos are never included.'}</T>
                {client ? <Btn small title={user ? 'Turn on cloud coach' : 'Sign in'} onPress={() => (user ? setPrefs({ privacy: { ...pr.privacy, coachCloud: true } }) : go('/auth'))} style={{ alignSelf: 'flex-start' }} /> : null}
              </Panel>
            ) : <Btn small kind="ghost" title="Turn off cloud coach" onPress={() => setPrefs({ privacy: { ...pr.privacy, coachCloud: false } })} style={{ alignSelf: 'flex-start' }} />}
          </>
        ) : tab === 'chat' ? (
          <>
            {!msgs.length ? <Note>Ask about progress, volume, fatigue, working weights, goals or meet attempts. Answers come with the numbers behind them.</Note> : null}
            {msgs.map((m) => (
              <View key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? alpha(c.orange, 0.2) : c.card, borderWidth: 1, borderColor: m.role === 'user' ? alpha(c.orange, 0.4) : c.line, borderRadius: 4, padding: 14, gap: 8 }}>
                <T k="body" selectable>{m.text}</T>
                {m.evidence?.length ? <View style={{ borderLeftWidth: 2, borderColor: c.orange, paddingLeft: 10 }}>{m.evidence.map((e, i) => <T key={i} k="label" color={c.silver}>{e}</T>)}</View> : null}
                {m.role === 'coach' ? <T k="label">{m.source === 'claude' ? 'Claude' : 'On-device analysis'}</T> : null}
              </View>
            ))}
            {busy ? <T k="small">Reading your log...</T> : null}
          </>
        ) : <ReportView kind={tab} />}
      </ScrollView>
      {tab === 'chat' || tab === 'insights' ? (
        <View style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg2, paddingBottom: 10 + ins.bottom, paddingTop: 10, gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}>
            {SUGGESTED.map((q) => <Pressable key={q} onPress={() => void ask(q)} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 4, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: pressed ? c.raised : 'transparent' })}><T k="small" color={c.silver}>{q}</T></Pressable>)}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: gutter, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
            <TextInput value={text} onChangeText={setText} onSubmitEditing={() => void ask(text)} placeholder="Ask your coach" placeholderTextColor="#6C6F78" accessibilityLabel="Ask your coach" maxLength={1000} returnKeyType="send" style={[{ flex: 1, minHeight: 50, backgroundColor: c.card, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 4, paddingHorizontal: 14, color: c.text, fontFamily: font.body, fontSize: 16 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null]} />
            <Pressable onPress={() => void ask(text)} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 54, borderRadius: 4, backgroundColor: c.orange, opacity: text.trim() && !busy ? 1 : 0.4, alignItems: 'center', justifyContent: 'center' }}><Icon name="up" color={c.onOrange} width={2.6} /></Pressable>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function ReportView({ kind }: { kind: 'week' | 'month' }) {
  const d = useData();
  const u = useUnit();
  const [off, setOff] = useState(0);
  const r = report(d, kind, off);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn name="back" label="Earlier" onPress={() => setOff(off + 1)} />
        <T k="h2" center style={{ flex: 1 }}>{r.title}</T>
        <IconBtn name="next" label="Later" disabled={off === 0} onPress={() => setOff(off - 1)} />
      </View>
      <Panel style={{ gap: 6 }}>{r.summary.map((s) => <T key={s} k="body">{s}</T>)}</Panel>
      <List>
        <View style={{ flexDirection: 'row', padding: 12, borderBottomWidth: 1, borderColor: c.line }}><T k="label" style={{ flex: 1.4 }} /><T k="label" style={{ flex: 1 }} color={c.orange}>This {kind}</T><T k="label" style={{ flex: 1 }}>Before</T></View>
        {[...r.stats.map((s) => [s.label, s.value, s.prev]), ...LIFTS.map((l) => { const x = r.lifts.find((q) => q.lift === l); return [`${LIFT_NAME[l]} best estimate`, fmt(x?.e1 ? r1(x.e1) : undefined, u), fmt(x?.prev ? r1(x.prev) : undefined, u)]; })].map(([a, b, z]) => <View key={a} style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line }}><T k="small" style={{ flex: 1.4 }}>{a}</T><T k="strong" style={{ flex: 1 }}>{b}</T><T k="small" style={{ flex: 1 }}>{z}</T></View>)}
      </List>
      {r.advice.length ? <Panel accent={c.orange} style={{ gap: 6 }}><T k="h3">What I would do</T>{r.advice.map((a) => <T key={a} k="body" color={c.silver}>{a}</T>)}</Panel> : null}
    </View>
  );
}
