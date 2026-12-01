import { Image } from 'expo-image';
import { View } from 'react-native';

import { art, badges } from '@/art';
import { recordTitle, replay } from '@/components/Celebration';
import { Cols, Empty, go, Grid, Head, List, Panel, Row, Screen, T } from '@/components/ui';
import { ACHIEVEMENT_BY_ID, DAY, fmt, fmtBig, LIFT_NAME, LIFTS, isHard, meetResult, niceDate, rankFor, RANKS, tonnage, totalXp } from '@/engine';
import { useData, useUnit } from '@/store';
import { doneWorkouts } from '@/store/actions';
import { alpha, c, LIFT_COLOR, LIFT_TEXT, useLayout } from '@/theme';

export default function Hall() {
  const d = useData();
  const u = useUnit();
  const { wide } = useLayout();
  const meets = Object.values(d.db.competitions).filter((m) => m.status === 'done').sort((a, b) => b.date.localeCompare(a.date));
  const ws = doneWorkouts(d.db);
  const first = ws[ws.length - 1];
  const ms = [100, 200, 300, 400, 500, 600, 700, 800].filter((t) => d.records.total >= t);
  const totals = d.records.events.filter((e) => e.kind === 'total');
  const xp = totalXp(Object.values(d.db.xp));
  const unlocked = Object.values(d.db.unlocked).sort((a, b) => b.date - a.date).map((x) => ACHIEVEMENT_BY_ID[x.id]).filter(Boolean);
  const empty = !ws.length && !meets.length && !LIFTS.some((l) => d.records.best[l]);
  return (
    <Screen title="Hall of fame" sub="Everything you have earned, kept for good." art={wide ? art.hall : art.hallTall} artHeight={wide ? 440 : 420} tint="#B98525">
      {empty ? <Empty icon="trophy" title="The hall is ready" text="Your first session, record and competition are displayed here." action="Train" onPress={() => go('/train')} /> : (
        <>
          <Cols min={240}>{LIFTS.map((l) => { const b = d.records.best[l]; return <Panel key={l} accent={LIFT_COLOR[l]} onPress={() => go(`/lift/${l}`)} label={LIFT_NAME[l]} style={{ borderColor: alpha('#F5B13D', 0.3) }}><T k="label">{LIFT_NAME[l]}</T><T k="num" size={54} color={LIFT_TEXT[l]}>{b ? fmt(b.kg, u) : '–'}</T><T k="small">{b?.date ? niceDate(b.date, true) : b ? 'Reported by you' : 'Not yet'}</T></Panel>; })}</Cols>
          <Grid min={130} cells={[{ label: 'Best total', value: d.records.total ? fmt(d.records.total, u) : '–', color: '#F5B13D' }, { label: 'Sessions', value: String(ws.length) }, { label: `Lifetime lifted (${u})`, value: fmtBig(tonnage(d.sets.filter((s) => isHard(s.set))), u) }, { label: 'Since', value: first ? niceDate(first.startedAt, true) : '–', sub: first ? `${Math.floor((d.now - first.startedAt) / DAY)} days` : undefined }]} />
          <View><Head>Competition results</Head>{meets.length ? <List>{meets.map((m, i) => <Row key={m.id} icon="trophy" color={m.place === 1 ? '#F5B13D' : m.place === 2 ? c.silver : m.place === 3 ? '#B0754A' : c.mute} title={m.name} sub={`${niceDate(m.date, true)}${m.place ? `, place ${m.place}` : ''}`} right={<T k="num" size={23}>{fmt(meetResult(m).total, u)}</T>} onPress={() => go(`/competition/${m.id}`)} last={i === meets.length - 1} />)}</List> : <Empty icon="flag" title="No meets yet" text="Competition results stay here for life." />}</View>
          <Cols min={320}>
            <View><Head>Total milestones</Head><List>{ms.map((t, i) => { const e = totals.find((x) => x.kg >= t); return <Row key={t} title={`${fmt(t, u)} total`} sub={e ? niceDate(e.date, true) : 'Reached before your first total record here'} icon="star" color="#F5B13D" last={i === ms.length - 1} />; })}{!ms.length ? <View style={{ padding: 16 }}><T k="small">First milestone: {fmt(100, u)}.</T></View> : null}</List></View>
            <View><Head>Ranks reached</Head><List>{RANKS.filter((r) => xp >= r.xp).map((r, i, a) => <Row key={r.level} title={r.name} sub={r.text} right={<Image source={badges[r.badge]} style={{ width: 40, height: 40 }} contentFit="contain" alt="" />} last={i === a.length - 1} />)}</List><T k="label" style={{ marginTop: 6 }}>Now: {rankFor(xp).rank.name}</T></View>
          </Cols>
          {unlocked.length ? <View><Head>Trophies</Head><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{unlocked.map((a) => <View key={a.id} style={{ width: 104, alignItems: 'center' }}><Image source={badges[a.badge]} style={{ width: 92, height: 92 }} contentFit="contain" alt="" /><T k="label" center color={c.silver}>{a.title}</T></View>)}</View></View> : null}
          <Cols min={320}>
            <View><Head>Personal bests</Head><List>{d.records.events.filter((e) => e.kind === 'weight').slice(-12).reverse().map((e, i, a) => <Row key={e.id} title={recordTitle(e)} sub={niceDate(e.date, true)} right={<T k="num" size={20}>{fmt(e.kg, u)}</T>} onPress={() => replay(e)} last={i === a.length - 1} />)}</List></View>
            <View><Head>Training cycles</Head><List>{Object.values(d.db.cycles).sort((a, b) => b.start.localeCompare(a.start)).map((x, i, a) => <Row key={x.id} title={x.name} sub={`${niceDate(x.start)} to ${niceDate(x.end, true)}`} icon="flag" onPress={() => go('/cycles')} last={i === a.length - 1} />)}{!Object.keys(d.db.cycles).length ? <View style={{ padding: 16 }}><T k="small">None yet.</T></View> : null}</List></View>
          </Cols>
        </>
      )}
    </Screen>
  );
}
