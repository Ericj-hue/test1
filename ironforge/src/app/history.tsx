import { useState } from 'react';
import { View } from 'react-native';

import { sessionLine, sessionSets, volumeText } from '@/components/session';
import { Btn, Chips, Empty, Field, go, Head, List, Row, Screen, T } from '@/components/ui';
import { groupBy, LIFT_SHORT, LIFTS, MONTHS, niceDate, ymd } from '@/engine';
import { useData, useUnit } from '@/store';
import { doneWorkouts } from '@/store/actions';
import { c } from '@/theme';

export default function History() {
  const d = useData();
  const u = useUnit();
  const [q, setQ] = useState('');
  const [l, setL] = useState('all');
  const [n, setN] = useState(40);
  const s = q.trim().toLowerCase();
  const all = doneWorkouts(d.db).filter((w) => (l === 'all' || w.exercises.some((x) => d.ex[x.exerciseId]?.category === l)) && (!s || w.name.toLowerCase().includes(s) || (w.notes ?? '').toLowerCase().includes(s) || w.exercises.some((x) => d.ex[x.exerciseId]?.name.toLowerCase().includes(s))));
  const groups = Object.entries(groupBy(all.slice(0, n), (w) => ymd(w.startedAt).slice(0, 7)));
  return (
    <Screen title="History" sub={`${all.length} session${all.length === 1 ? '' : 's'}`} narrow tint={c.orange}>
      <Field value={q} onChange={setQ} placeholder="Search sessions, exercises or notes" />
      <Chips wrap={false} options={[{ v: 'all', label: 'All' }, ...LIFTS.map((v) => ({ v: v as string, label: LIFT_SHORT[v] }))]} value={l} onChange={setL} />
      {groups.map(([k, ws]) => (
        <View key={k}>
          <Head right={<T k="label">{ws.length} sessions</T>}>{`${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}`}</Head>
          <List>{ws.map((w, i) => <Row key={w.id} title={w.name} sub={`${niceDate(w.startedAt)}. ${sessionLine(w, d.ex, u)}`} right={<View style={{ alignItems: 'flex-end' }}><T k="strong">{volumeText(w, u)}</T><T k="label">{sessionSets(w).length} sets</T></View>} onPress={() => go(`/session/${w.id}`)} last={i === ws.length - 1} />)}</List>
        </View>
      ))}
      {!all.length ? <Empty icon="clock" title={s || l !== 'all' ? 'Nothing matches' : 'No sessions yet'} text={s || l !== 'all' ? 'Try another search.' : 'Finished sessions appear here.'} /> : null}
      {all.length > n ? <Btn title="Show more" kind="ghost" onPress={() => setN(n + 60)} /> : null}
    </Screen>
  );
}
