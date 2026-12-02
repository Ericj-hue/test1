import { View } from 'react-native';

import { art } from '@/art';
import { Btn, Cols, Empty, go, Head, List, Panel, Row, Screen, T } from '@/components/ui';
import { ago, currentWeek, DAYS, niceDate, schedule, weekdayOf, weekInfo, weekOf, ymd } from '@/engine';
import { useData, useUnit } from '@/store';
import { activeWorkout, beginDay, beginEmpty, doneWorkouts, repeatWorkout } from '@/store/actions';
import { sessionLine } from '@/components/session';
import { c } from '@/theme';

export default function Train() {
  const d = useData();
  const u = useUnit();
  const active = activeWorkout(d.db);
  const p = Object.values(d.db.programs).find((x) => x.active);
  const w = p ? currentWeek(p, ymd(d.now)) : null;
  const plan = schedule(p, Object.values(d.db.workouts), weekOf(d.now), 7);
  const recent = doneWorkouts(d.db).slice(0, 4);
  return (
    <Screen title="Train" back={false} art={art.train} artPosition="top center" artHeight={280}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {active ? <Btn title="Resume session" icon="bolt" onPress={() => go(`/workout/${active.id}`)} style={{ flexGrow: 1 }} /> : <Btn title="Start empty session" icon="plus" onPress={() => go(`/workout/${beginEmpty()}`)} style={{ flexGrow: 1 }} />}
        {!active && recent[0] ? <Btn title="Repeat last session" icon="copy" kind="ghost" onPress={() => go(`/workout/${repeatWorkout(recent[0])}`)} style={{ flexGrow: 1 }} /> : null}
      </View>
      <View>
        <Head sub={p ? (w === null ? (p.startDate && p.startDate <= ymd(d.now) ? `${p.name}, finished` : `Starts ${p.startDate ? niceDate(p.startDate) : 'when you choose'}`) : `${p.name}, week ${w + 1}${weekInfo(p, w).block ? `, ${weekInfo(p, w).block!.name.toLowerCase()} block` : ''}`) : undefined} right={p ? <Btn title="Program" kind="ghost" small onPress={() => go(`/program/${p.id}`)} /> : undefined}>This week</Head>
        {!p ? <Empty icon="calendar" title="No active program" text="Choose a template or build your own. Working weights are calculated from your training maxes." action="Browse programs" onPress={() => go('/programs')} /> : (
          <List>
            {plan.map((s, i) => (
              <Row
                key={`${s.date}${s.day.id}`} title={s.day.name} last={i === plan.length - 1}
                sub={`${DAYS[weekdayOf(s.date)]} ${niceDate(s.date)}${s.date === ymd(d.now) ? ', today' : ''}`}
                icon={s.done ? 'check' : s.date < ymd(d.now) ? 'clock' : 'train'} color={s.done ? c.good : s.date === ymd(d.now) ? c.orange : c.silver}
                right={s.done ? <T k="small" color={c.good}>Done</T> : <Btn small kind={s.date === ymd(d.now) ? 'main' : 'ghost'} title="Start" onPress={() => go(`/workout/${beginDay(p, s.day, s.week)}`)} />}
                onPress={s.done ? () => go(`/session/${s.done!.id}`) : undefined}
              />
            ))}
            {!plan.length ? <View style={{ padding: 16 }}><T k="small">Nothing scheduled this week.</T></View> : null}
          </List>
        )}
      </View>
      <Cols min={230}>
        {([['Programs', 'Templates, builder, reports', 'list', '/programs'], ['Exercise library', 'Variations and your own', 'train', '/exercises'], ['Calendar', 'Every session by date', 'calendar', '/calendar'], ['History', 'Search, repeat, edit', 'clock', '/history'], ['Plate calculator', 'What to load each side', 'plate', '/plates'], ['Video library', 'Technique and comparison', 'video', '/videos'], ['Training cycles', 'Blocks and their reports', 'flag', '/cycles'], ['Time machine', 'Replay any week or block', 'undo', '/timemachine']] as const).map(([t, s, , href]) => (
          <Panel key={t} onPress={() => go(href)} label={t}><T k="h3">{t}</T><T k="small">{s}</T></Panel>
        ))}
      </Cols>
      <View>
        <Head right={<Btn title="All" kind="ghost" small onPress={() => go('/history')} />}>Recent sessions</Head>
        {recent.length ? <List>{recent.map((x, i) => <Row key={x.id} title={x.name} sub={`${ago(x.startedAt, d.now)}. ${sessionLine(x, d.ex, u)}`} icon="train" onPress={() => go(`/session/${x.id}`)} last={i === recent.length - 1} />)}</List> : <Empty icon="train" title="No sessions yet" text="Your training history starts with the first one." />}
      </View>
    </Screen>
  );
}
