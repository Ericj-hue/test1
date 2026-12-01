import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { sessionLine } from '@/components/session';
import { go, IconBtn, List, Panel, Row, Screen, T } from '@/components/ui';
import { addDays, DAYS, fromYmd, MONTHS, niceDate, schedule, weekOf, ymd } from '@/engine';
import { useData, useUnit } from '@/store';
import { beginDay, doneWorkouts } from '@/store/actions';
import { alpha, c } from '@/theme';

export default function Calendar() {
  const d = useData();
  const u = useUnit();
  const today = ymd(d.now);
  const [m, setM] = useState(today.slice(0, 7));
  const [sel, setSel] = useState(today);
  const first = `${m}-01`;
  const start = weekOf(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const p = Object.values(d.db.programs).find((x) => x.active);
  const plan = schedule(p, Object.values(d.db.workouts), start, 42);
  const done = doneWorkouts(d.db);
  const meets = Object.values(d.db.competitions);
  const on = (k: string) => ({ w: done.filter((w) => ymd(w.startedAt) === k), s: plan.filter((x) => x.date === k && !x.done), m: meets.filter((x) => x.date === k), r: Object.values(d.db.recovery).some((x) => x.date === k && x.restDay) });
  const shift = (n: number) => {
    const x = fromYmd(first);
    x.setMonth(x.getMonth() + n);
    setM(ymd(x).slice(0, 7));
  };
  const s = on(sel);
  return (
    <Screen title="Calendar" narrow tint={c.orange}>
      <Panel pad={10}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><IconBtn name="back" label="Month before" onPress={() => shift(-1)} /><T k="h2" center style={{ flex: 1 }}>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</T><IconBtn name="next" label="Month after" onPress={() => shift(1)} /></View>
        <View style={{ flexDirection: 'row' }}>{DAYS.map((x) => <T key={x} k="label" center style={{ flex: 1, paddingVertical: 6 }}>{x}</T>)}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((k) => {
            const x = on(k);
            return (
              <Pressable key={k} onPress={() => setSel(k)} accessibilityRole="button" accessibilityState={{ selected: k === sel }} accessibilityLabel={`${niceDate(k, true)}${x.w.length ? ', trained' : x.s.length ? ', planned' : ''}${x.m.length ? ', competition' : ''}`} style={{ width: `${100 / 7}%`, height: 54, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: k.startsWith(m) ? 1 : 0.35, borderRadius: 4, borderWidth: 1, borderColor: k === sel ? c.orange : 'transparent', backgroundColor: x.w.length ? alpha(c.orange, 0.2) : 'transparent' }}>
                <T k="strong" color={k === today ? c.orange : undefined}>{Number(k.slice(8))}</T>
                <View style={{ flexDirection: 'row', gap: 3, height: 5 }}>{x.w.length ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.orange }} /> : null}{x.s.length ? <View style={{ width: 5, height: 5, borderRadius: 3, borderWidth: 1, borderColor: c.silver }} /> : null}{x.m.length ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#F5B13D' }} /> : null}{x.r ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.good }} /> : null}</View>
              </Pressable>
            );
          })}
        </View>
        <T k="label" center style={{ paddingTop: 6 }}>Filled: trained. Ring: planned. Gold: competition. Green: rest day.</T>
      </Panel>
      <View>
        <T k="h2" style={{ marginBottom: 10 }}>{niceDate(sel, true)}</T>
        <List>
          {s.m.map((x) => <Row key={x.id} icon="flag" color="#F5B13D" title={x.name} sub="Competition" onPress={() => go(`/competition/${x.id}`)} />)}
          {s.w.map((w) => <Row key={w.id} icon="check" color={c.good} title={w.name} sub={sessionLine(w, d.ex, u)} onPress={() => go(`/session/${w.id}`)} />)}
          {s.s.map((x) => <Row key={x.day.id} icon="train" title={x.day.name} sub={`Planned, week ${x.week + 1}. Tap to start`} onPress={() => p && go(`/workout/${beginDay(p, x.day, x.week)}`)} />)}
          {!s.m.length && !s.w.length && !s.s.length ? <View style={{ padding: 16 }}><T k="small">{s.r ? 'Rest day.' : 'Nothing on this day.'}</T></View> : null}
        </List>
      </View>
    </Screen>
  );
}
