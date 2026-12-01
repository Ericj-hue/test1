import { useState } from 'react';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { art, badges } from '@/art';
import { recordTitle, replay } from '@/components/Celebration';
import { LiftCard } from './index';
import { Art, Btn, Chips, Cols, Empty, go, Grid, Head, List, Panel, Row, Screen, T, Tag } from '@/components/ui';
import { countdown, fmt, LIFT_SHORT, LIFTS, meetResult, niceDate, r1, rankFor, totalXp, ymd } from '@/engine';
import { useData, useUnit } from '@/store';
import { c, LIFT_COLOR, LIFT_TEXT } from '@/theme';

export default function Records() {
  const d = useData();
  const u = useUnit();
  const [f, setF] = useState('all');
  const [more, setMore] = useState(30);
  const list = d.records.events.filter((e) => f === 'all' || (f === 'total' ? e.kind === 'total' : f === 'rep' ? e.kind === 'rep' : e.lift === f && e.kind !== 'total')).reverse();
  const next = Object.values(d.db.competitions).filter((x) => x.status === 'planned' && x.date >= ymd(d.now)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const past = Object.values(d.db.competitions).filter((x) => x.status === 'done').sort((a, b) => b.date.localeCompare(a.date));
  const rk = rankFor(totalXp(Object.values(d.db.xp)));
  return (
    <Screen title="Records" back={false} art={art.hall} artHeight={280}>
      <Cols min={250}>{LIFTS.map((l) => <LiftCard key={l} lift={l} />)}</Cols>
      <Grid min={130} cells={[
        { label: 'SBD total', value: d.records.total ? fmt(d.records.total, u) : '–', sub: 'Best lifts, any day', color: c.orange },
        { label: 'Best meet total', value: d.records.meetTotal ? fmt(d.records.meetTotal.kg, u) : d.profile?.bestMeetTotal ? fmt(d.profile.bestMeetTotal, u) : '–', sub: d.records.meetTotal ? d.records.meetTotal.competition.name : d.profile?.bestMeetTotal ? 'Reported by you' : 'On one day, on the platform' },
        { label: 'Records set', value: String(d.records.events.length) },
        ...LIFTS.map((l) => ({ label: `${LIFT_SHORT[l]} tested`, value: d.records.tested[l] ? fmt(d.records.tested[l]!.kg, u) : '–', color: LIFT_TEXT[l] })),
      ]} />
      <Cols min={300}>
        <Panel onPress={() => go(next ? `/competition/${next.id}` : '/competitions')} label="Competition mode" pad={0} style={{ overflow: 'hidden' }}>
          <Art source={art.competition} fade="left" tint={c.card} lazy style={{ minHeight: 170, padding: 18, justifyContent: 'center', gap: 4 }}><T k="label" color={c.silver}>Competition mode</T><T k="h1" style={{ fontSize: 30, lineHeight: 32 }}>{next ? `${countdown(next, ymd(d.now))} days` : 'Plan a meet'}</T><T k="small" color={c.silver}>{next ? `${next.name}, ${niceDate(next.date, true)}` : 'Countdown, attempts, scoring'}</T></Art>
        </Panel>
        <Panel onPress={() => go('/hall')} label="Hall of fame" pad={0} style={{ overflow: 'hidden' }}>
          <Art source={art.hall} fade="left" tint={c.card} lazy style={{ minHeight: 170, padding: 18, justifyContent: 'center', gap: 4 }}><T k="label" color={c.silver}>Hall of fame</T><T k="h1" style={{ fontSize: 30, lineHeight: 32 }}>{d.records.events.length + past.length} entries</T><T k="small" color={c.silver}>Your lifetime archive</T></Art>
        </Panel>
        <Panel onPress={() => go('/achievements')} label="Achievements" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 130 }}><Image source={badges[rk.rank.badge]} style={{ width: 86, height: 86 }} contentFit="contain" alt="" /><View style={{ flex: 1 }}><T k="h2" color={rk.rank.color}>{rk.rank.name}</T><T k="small">{Object.keys(d.db.unlocked).length} achievements unlocked</T></View></Panel>
        <Panel onPress={() => go('/community')} label="Leaderboards" style={{ minHeight: 130, justifyContent: 'center' }}><T k="h2">Leaderboards</T><T k="small">Friends, groups, challenges and fair rankings</T></Panel>
      </Cols>
      <View>
        <Head sub="Tap one to replay it">Timeline</Head>
        <View style={{ marginBottom: 12 }}><Chips wrap={false} options={[{ v: 'all', label: 'All' }, ...LIFTS.map((l) => ({ v: l as string, label: LIFT_SHORT[l] })), { v: 'total', label: 'Total' }, { v: 'rep', label: 'Rep records' }]} value={f} onChange={setF} /></View>
        {list.length ? (
          <View>
            {list.slice(0, more).map((e, i) => {
              const yr = e.date.slice(0, 4);
              const first = i === 0 || list[i - 1].date.slice(0, 4) !== yr;
              return (
                <View key={e.id}>
                  {first ? <T k="h2" color={c.mute} style={{ marginTop: i ? 16 : 0, marginBottom: 8 }}>{yr}</T> : null}
                  <View style={{ flexDirection: 'row' }}>
                    <View style={{ width: 22, alignItems: 'center' }}><View style={{ width: 2, flex: 1, backgroundColor: c.line }} /><View style={{ position: 'absolute', top: 24, width: 10, height: 10, borderRadius: 5, backgroundColor: e.lift ? LIFT_COLOR[e.lift] : c.silver }} /></View>
                    <View style={{ flex: 1 }}><Row title={recordTitle(e)} sub={`${niceDate(e.date)}${e.kind === 'weight' && e.reps > 1 ? `, ${e.reps} reps` : ''}, +${fmt(r1(e.kg - e.previous), u)}${e.source === 'meet' ? ', competition' : ''}`} right={<T k="num" size={24}>{fmt(e.kg, u)}</T>} onPress={() => replay(e)} last /></View>
                  </View>
                </View>
              );
            })}
            {list.length > more ? <Btn title="Show more" kind="ghost" small onPress={() => setMore(more + 40)} /> : null}
          </View>
        ) : <Empty icon="trophy" title="No records here yet" text="The first entry for a lift sets the mark. Records start when you beat it." />}
      </View>
      {past.length ? <View><Head>Competition results</Head><List>{past.slice(0, 5).map((m, i, a) => <Row key={m.id} title={m.name} sub={`${niceDate(m.date, true)}, ${m.weightClass} kg class`} right={m.place ? <Tag color={m.place === 1 ? '#F5B13D' : c.silver}>{`Place ${m.place}`}</Tag> : <T k="num" size={20}>{fmt(meetResult(m).total, u)}</T>} onPress={() => go(`/competition/${m.id}`)} last={i === a.length - 1 || i === 4} />)}</List></View> : null}
    </Screen>
  );
}
