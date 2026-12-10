import { View } from 'react-native';

import { Bar, Btn, Empty, go, Grid, Head, List, Note, Row, Screen, T } from '@/components/ui';
import { ago, dailyMissions, rankFor, schedule, totalXp, weeklyChallenges, weekOf, XP_LABEL, ymd } from '@/engine';
import { useData } from '@/store';
import { c } from '@/theme';

export default function Missions() {
  const d = useData();
  const xp = Object.values(d.db.xp).sort((a, b) => b.date - a.date);
  const total = totalXp(xp);
  const { rank, next, progress } = rankFor(total);
  const p = Object.values(d.db.programs).find((x) => x.active);
  const ws = Object.values(d.db.workouts);
  const daily = dailyMissions(d.db, schedule(p, ws, ymd(d.now), 1).length > 0, d.now);
  const week = weeklyChallenges(d.db, schedule(p, ws, weekOf(d.now), 7).length, d.prefs.weeklyTarget, d.now);
  const goals = Object.values(d.db.goals).filter((g) => !g.doneAt);
  return (
    <Screen title="Missions" narrow tint={c.orange}>
      <View style={{ gap: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T k="h2" color={rank.color}>{rank.name}</T><T k="num" size={24}>{total.toLocaleString('en')} XP</T></View><Bar value={progress} color={rank.color} height={8} /><T k="label">{next ? `${(next.xp - total).toLocaleString('en')} XP to ${next.name}` : 'Highest rank reached'}</T></View>
      <View><Head>Today</Head><List>{daily.map((m, i) => <Row key={m.id} title={m.title} sub={m.done ? 'Done' : `+${d.prefs.xp.mission} XP`} icon={m.done ? 'check' : 'target'} color={m.done ? c.good : c.silver} onPress={() => go(m.link)} last={i === daily.length - 1} />)}</List></View>
      <View>
        <Head sub="Resets on Monday">This week</Head>
        <List>{week.map((m, i) => <View key={m.id} style={{ borderBottomWidth: i === week.length - 1 ? 0 : 1, borderColor: c.line }}><Row title={m.title} sub={m.done ? `Done, +${d.prefs.xp.challenge} XP` : `${m.progress} of ${m.target}`} icon={m.done ? 'check' : 'flag'} color={m.done ? c.good : c.silver} onPress={() => go(m.link)} last /><View style={{ paddingHorizontal: 14, paddingBottom: 12 }}><Bar value={m.progress / m.target} color={m.done ? c.good : c.orange} /></View></View>)}</List>
      </View>
      <Grid cells={[{ label: 'Steady weeks', value: String(d.over.streakWeeks), sub: 'Weeks on target, with room for rest and deloads', color: c.orange }, { label: 'Missions done', value: String(xp.filter((x) => x.kind === 'mission').length) }, { label: 'Challenges done', value: String(xp.filter((x) => x.kind === 'challenge').length) }]} />
      <Note>Streaks count weeks, so rest days never break one, and an easier week is allowed each month. Extra sessions earn nothing.</Note>
      <View><Head right={<Btn small kind="ghost" title="Goals" onPress={() => go('/goals')} />}>Personal challenges</Head>{goals.length ? <List>{goals.map((g, i) => <Row key={g.id} title={g.title} sub={g.due ? `By ${g.due}` : 'No deadline'} icon="target" onPress={() => go('/goals')} last={i === goals.length - 1} />)}</List> : <Empty icon="target" title="Set your own" text="A goal you choose, with your own date." action="Add a goal" onPress={() => go('/goals')} />}</View>
      <View><Head>XP history</Head>{xp.length ? <List>{xp.slice(0, 40).map((x, i, a) => <Row key={x.id} title={x.reason} sub={`${XP_LABEL[x.kind]}, ${ago(x.date, d.now)}`} right={<T k="num" size={19} color={c.orange}>+{x.amount}</T>} last={i === a.length - 1} />)}</List> : <Empty icon="bolt" title="No XP yet" text="Finish a session, check in or weigh in to earn your first." />}</View>
    </Screen>
  );
}
