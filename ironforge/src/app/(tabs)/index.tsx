import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { art, badges, liftArt } from '@/art';
import { recordTitle } from '@/components/Celebration';
import { LineChart, Ring } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Wordmark } from '@/components/Nav';
import { Art, Bar, Btn, Cols, CountUp, Empty, go, Grid, Head, IconBtn, List, Panel, Row, Screen, Sheet, T, ToggleRow } from '@/components/ui';
import { ACHIEVEMENT_BY_ID, ago, bwStats, byLift, countdown, currentWeek, dailyMissions, DASH_CARDS, e1Series, fmt, fmtBig, fromKg, insights, ipfGl, dots, LIFT_SHORT, LIFTS, niceDate, r1, rankFor, readiness, schedule, SCORE_VERSIONS, totalWeeks, totalXp, weekInfo, wilks, wilks2, ymd, type Lift } from '@/engine';
import { setPrefs, useApp, useData, usePrefs, useProfile, useUnit } from '@/store';
import { beginDay, beginEmpty, bodyweightNow } from '@/store/actions';
import { alpha, c, font, LIFT_COLOR, LIFT_TAG, LIFT_TEXT, useLayout } from '@/theme';

function Hero() {
  const { wide, gutter, width } = useLayout();
  const ins = useSafeAreaInsets();
  const d = useData();
  const me = useProfile();
  const u = useUnit();
  const unread = useApp((s) => Object.values(s.db.notices).filter((x) => !x.read).length);
  const sync = useApp((s) => (s.syncError ? 'offline' : s.pending ? 'saving' : ''));
  const { rank, next, progress } = rankFor(totalXp(Object.values(d.db.xp)));
  const bw = bodyweightNow(d.db);
  const h = new Date().getHours();
  const big = Math.min(150, Math.max(86, width * (wide ? 0.11 : 0.27)));
  return (
    <Art source={wide ? art.hero : art.heroTall} fade={wide ? 'left' : 'bottom'} style={{ minHeight: wide ? 400 : 470, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: ins.top + 10, paddingHorizontal: gutter }}>
        {wide ? null : <Wordmark size={22} />}
        <View style={{ flex: 1 }} />
        {sync ? <T k="label" color={sync === 'offline' ? c.warn : c.dim} style={{ marginRight: 8 }}>{sync === 'offline' ? 'Saved on device' : 'Syncing'}</T> : null}
        <IconBtn name="coach" label="Coach" onPress={() => go('/coach')} />
        <IconBtn name="bell" label={`Notifications${unread ? `, ${unread} unread` : ''}`} badge={unread} onPress={() => go('/notices')} />
      </View>
      <View style={{ paddingHorizontal: gutter, paddingBottom: 22, gap: 12 }}>
        <T k="h3" color={c.silver}>{h < 5 ? 'Late session' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, {me.name.split(' ')[0]}</T>
        <Pressable onPress={() => go('/records')} accessibilityRole="button" accessibilityLabel={d.records.total ? `SBD total ${fmt(d.records.total, u)}` : 'No total yet'}>
          {d.records.total ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <CountUp to={fromKg(d.records.total, u)} format={(n) => String(Math.round(n * 100) / 100)} size={big} style={{ fontFamily: font.black, letterSpacing: -2, lineHeight: big * 0.92 }} />
              <View style={{ paddingBottom: big * 0.1, paddingLeft: 10 }}>
                <T k="h2" color={c.orange}>{u}</T>
                <T k="label" color={c.silver}>SBD total</T>
              </View>
            </View>
          ) : (
            <T k="h1" style={{ maxWidth: 420 }}>Log all three lifts to forge your total</T>
          )}
        </Pressable>
        <Pressable onPress={() => go('/achievements')} accessibilityRole="button" accessibilityLabel={`Rank ${rank.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: 460 }}>
          <Image source={badges[rank.badge]} style={{ width: 58, height: 58 }} contentFit="contain" alt="" />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <T k="h3" color={rank.color}>{rank.name}</T>
              <T k="label" color={c.silver}>{next ? `${(next.xp - totalXp(Object.values(d.db.xp))).toLocaleString('en')} XP to ${next.name}` : 'Highest rank'}</T>
            </View>
            <Bar value={progress} color={rank.color} />
          </View>
        </Pressable>
        {bw ? <T k="small" color={c.silver}>Bodyweight {fmt(bw, u)}{me.weightClass ? `, ${me.weightClass} kg class` : ''}</T> : null}
      </View>
    </Art>
  );
}

function Today() {
  const d = useData();
  const p = Object.values(d.db.programs).find((x) => x.active);
  const plan = schedule(p, Object.values(d.db.workouts), ymd(d.now), 10);
  const today = plan.find((s) => s.date === ymd(d.now));
  const next = plan.find((s) => s.date > ymd(d.now) && !s.done);
  const main = today && !today.done ? today : null;
  const list = (main ?? next)?.day.exercises.slice(0, 4).map((x) => d.ex[x.exerciseId]?.name ?? 'Exercise') ?? [];
  return (
    <Panel accent={c.orange} pad={0} style={{ overflow: 'hidden' }}>
      <Art source={art.train} fade="left" tint={c.card} style={{ padding: 18, gap: 10, minHeight: 190, justifyContent: 'space-between' }} lazy>
        <View style={{ gap: 4 }}>
          <T k="label" color={c.silver}>{main ? `Today, week ${main.week + 1}` : today?.done ? 'Today is done' : p ? 'Rest day' : 'No program yet'}</T>
          <T k="h1" style={{ fontSize: 32, lineHeight: 34 }}>{main ? main.day.name : today?.done ? 'Session complete' : p ? 'Recover today' : 'Train your way'}</T>
          <T k="small" color={c.silver} style={{ maxWidth: 340 }}>{main ? list.join(', ') : next ? `Next: ${next.day.name}, ${ago(next.date, d.now)}` : 'Start an empty session, or pick a program and the weights are worked out for you.'}</T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {main && p ? <Btn title="Start session" icon="play" onPress={() => go(`/workout/${beginDay(p, main.day, main.week)}`)} /> : <Btn title="Log a workout" icon="plus" onPress={() => go(`/workout/${beginEmpty()}`)} />}
          {main ? <Btn title="Empty session" kind="ghost" onPress={() => go(`/workout/${beginEmpty()}`)} /> : !p ? <Btn title="Find a program" kind="ghost" onPress={() => go('/programs')} /> : null}
        </View>
      </Art>
    </Panel>
  );
}

export function LiftCard({ lift }: { lift: Lift }) {
  const d = useData();
  const u = useUnit();
  const best = d.records.best[lift];
  const e = d.records.e1[lift];
  const spark = e1Series(d.sets.filter(byLift(d.ex, lift, true)), 'week', u).slice(-16).map((p) => ({ ...p, y: fromKg(p.y, u) }));
  return (
    <Pressable onPress={() => go(`/lift/${lift}`)} accessibilityRole="button" accessibilityLabel={`${LIFT_SHORT[lift]}: ${best ? fmt(best.kg, u) : 'no record yet'}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, flexGrow: 1 })}>
      <Art source={liftArt[lift]} tint={c.card} fade="bottom" position="top center" style={{ borderRadius: 4, borderWidth: 1, borderColor: alpha(LIFT_COLOR[lift], 0.4), minHeight: 270, justifyContent: 'flex-end' }}>
        <View style={{ position: 'absolute', left: 0, top: 0, width: 46, height: 3, backgroundColor: LIFT_COLOR[lift] }} />
        <View style={{ padding: 16, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name={lift} size={20} color={LIFT_TEXT[lift]} />
            <T k="h3" color={LIFT_TEXT[lift]}>{LIFT_SHORT[lift]}</T>
          </View>
          {best ? <CountUp to={fromKg(best.kg, u)} format={(n) => `${Math.round(n * 100) / 100} ${u}`} size={52} style={{ lineHeight: 60 }} /> : <T k="h2" style={{ marginVertical: 12 }}>No record yet</T>}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T k="small">{best ? (best.source === 'reported' ? 'Reported by you' : `${best.reps === 1 ? 'Tested single' : `${best.reps} reps`}${best.date ? `, ${ago(best.date, d.now)}` : ''}`) : LIFT_TAG[lift]}</T>
              <T k="small">Estimated max {e ? fmt(e.kg, u) : '–'}</T>
            </View>
            {spark.length > 2 ? <View style={{ width: 104 }}><LineChart spark height={38} unit={u} series={[{ id: lift, label: lift, color: LIFT_COLOR[lift], points: spark }]} /></View> : null}
          </View>
        </View>
      </Art>
    </Pressable>
  );
}

function Scores() {
  const d = useData();
  const me = useProfile();
  const u = useUnit();
  const pr = usePrefs();
  const bw = bodyweightNow(d.db);
  const t = d.records.total;
  const sex = me.sex;
  const ok = bw && t && sex;
  const eq = me.equipment ?? 'raw';
  const w = pr.wilksVersion === 'wilks' ? wilks : wilks2;
  return (
    <View>
      <Head right={<IconBtn name="info" label="How scores work" onPress={() => go('/scores')} />}>Scores</Head>
      <Grid min={105} cells={[
        { label: 'DOTS', value: ok ? dots(sex, bw, t).toFixed(1) : '–', color: c.orange },
        { label: 'IPF GL', value: ok ? ipfGl(sex, bw, t, eq).toFixed(1) : '–' },
        { label: pr.wilksVersion === 'wilks' ? 'Wilks' : 'Wilks-2', value: ok ? w(sex, bw, t).toFixed(1) : '–' },
        { label: 'Times bodyweight', value: bw && t ? `${(t / bw).toFixed(2)}x` : '–' },
        { label: 'Estimated total', value: LIFTS.every((l) => d.records.e1[l]) ? fmt(r1(LIFTS.reduce((a, l) => a + d.records.e1[l]!.kg, 0)), u) : '–', sub: 'From estimates' },
      ]} />
      {!ok ? <T k="label" style={{ marginTop: 8 }}>Needs a total, your bodyweight and a scoring category. {t && bw ? 'Set the category in your profile.' : ''}</T> : <T k="label" style={{ marginTop: 8 }}>{SCORE_VERSIONS.dots}. {SCORE_VERSIONS.gl}.</T>}
    </View>
  );
}
function CoachCard() {
  const d = useData();
  const i = insights(d)[0];
  if (!i) return <Panel onPress={() => go('/coach')} label="Open coach"><T k="h3">Coach</T><T k="small">Nothing stands out in your recent training. Ask a question any time.</T></Panel>;
  const col = { good: c.good, info: c.silver, warn: c.warn, stop: c.bad }[i.tone];
  return (
    <Panel onPress={() => go('/coach')} label={`Coach: ${i.title}`} pad={0} style={{ overflow: 'hidden' }}>
      <Art source={art.coach} fade="left" tint={c.card} lazy style={{ padding: 18, gap: 8, minHeight: 170, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 9, alignItems: 'center' }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} /><T k="label" color={c.silver}>Coach</T></View>
        <T k="h2" style={{ maxWidth: 430 }}>{i.title}</T>
        <T k="body" color={c.silver} style={{ maxWidth: 430 }} numberOfLines={4}>{i.text}</T>
        <T k="label">{i.evidence[0]}</T>
      </Art>
    </Panel>
  );
}
function Week() {
  const d = useData();
  const u = useUnit();
  const o = d.over;
  const ch = o.prevVolume ? Math.round((o.weekVolume / o.prevVolume - 1) * 100) : null;
  return (
    <View>
      <Head>This week</Head>
      <Grid min={130} cells={[
        { label: 'Sessions', value: `${o.weekSessions}/${d.prefs.weeklyTarget}`, sub: 'Weekly target', color: o.weekSessions >= d.prefs.weeklyTarget ? c.good : undefined, onPress: () => go('/calendar') },
        { label: `Volume (${u})`, value: fmtBig(o.weekVolume, u), sub: ch === null ? 'No week to compare yet' : `${ch >= 0 ? '+' : ''}${ch}% on all of last week`, onPress: () => go('/stats') },
        { label: 'Consistency', value: o.consistency === null ? '–' : `${Math.round(o.consistency * 100)}%`, sub: o.weeksSeen ? `${o.weeksMet} of ${o.weeksSeen} weeks on target` : 'After your first full week' },
        { label: 'Steady weeks', value: String(o.streakWeeks), sub: 'Rest days always count', color: c.orange, onPress: () => go('/missions') },
      ]} />
    </View>
  );
}
function Missions() {
  const d = useData();
  const p = Object.values(d.db.programs).find((x) => x.active);
  const list = dailyMissions(d.db, schedule(p, Object.values(d.db.workouts), ymd(d.now), 1).length > 0, d.now);
  return (
    <View>
      <Head right={<Btn title="All" kind="ghost" small onPress={() => go('/missions')} />}>Daily missions</Head>
      <List>
        {list.map((m, i) => <Row key={m.id} title={m.title} sub={m.done ? 'Done' : '+30 XP'} icon={m.done ? 'check' : 'target'} color={m.done ? c.good : c.silver} onPress={() => go(m.link)} last={i === list.length - 1} />)}
      </List>
    </View>
  );
}
function Chart() {
  const d = useData();
  const u = useUnit();
  const from = d.now - 182 * 86400000;
  const series = LIFTS.map((l) => ({ id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: e1Series(d.sets.filter(byLift(d.ex, l, true)).filter((s) => s.at > from), 'week', u).map((p) => ({ ...p, y: fromKg(p.y, u) })) }));
  return (
    <View>
      <Head sub="Best estimated max each week, last six months" right={<Btn title="Lab" kind="ghost" small onPress={() => go('/stats')} />}>Strength progression</Head>
      <Panel>{series.some((s) => s.points.length) ? <LineChart series={series} unit={u} /> : <Empty icon="stats" title="Your chart starts here" text="Log squat, bench or deadlift sets of 1–12 reps and your progress appears." />}</Panel>
    </View>
  );
}
function CycleCard() {
  const d = useData();
  const p = Object.values(d.db.programs).find((x) => x.active);
  const w = p ? currentWeek(p, ymd(d.now)) : null;
  const info = p && w !== null ? weekInfo(p, w) : null;
  const m = Object.values(d.db.competitions).filter((x) => x.status === 'planned' && x.date >= ymd(d.now)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const cy = Object.values(d.db.cycles).find((x) => x.start <= ymd(d.now) && x.end >= ymd(d.now));
  return (
    <Cols min={280}>
      <Panel onPress={() => go(p ? `/program/${p.id}` : '/programs')} label="Training cycle">
        <T k="label">Training cycle</T>
        <T k="h2">{p ? p.name : (cy?.name ?? 'None running')}</T>
        {p && w !== null ? <><T k="small">{info?.block?.name} block, week {w + 1} of {totalWeeks(p)}</T><View style={{ marginTop: 10 }}><Bar value={(w + 1) / totalWeeks(p)} /></View></> : <T k="small">{cy ? `Until ${niceDate(cy.end)}` : 'Pick a program to plan your weeks.'}</T>}
      </Panel>
      <Panel onPress={() => go(m ? `/competition/${m.id}` : '/competitions')} label="Next competition">
        <T k="label">Next competition</T>
        {m ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><T k="num" size={46} color={c.orange}>{countdown(m, ymd(d.now))}</T><View style={{ flex: 1 }}><T k="h3">{m.name}</T><T k="small">days, {niceDate(m.date, true)}</T></View></View> : <><T k="h2">None planned</T><T k="small">Add one to get a countdown and attempt planner.</T></>}
      </Panel>
    </Cols>
  );
}
function RecoveryCard() {
  const d = useData();
  const u = useUnit();
  const r = Object.values(d.db.recovery).find((x) => x.date === ymd(d.now));
  const v = readiness(r);
  const b = bwStats(Object.values(d.db.bodyweight), d.now);
  return (
    <Cols min={280}>
      <Panel onPress={() => go('/recovery')} label="Recovery" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring value={v === null ? null : v / 100} label={v === null ? '–' : String(v)} sub="of 100" color={v === null ? c.mute : v >= 60 ? c.good : v >= 40 ? c.warn : c.bad} />
        <View style={{ flex: 1 }}><T k="h3">{v === null ? 'Check in' : v >= 70 ? 'Feeling ready' : v >= 45 ? 'Moderate' : 'Take it easier'}</T><T k="small">{v === null ? 'Thirty seconds: sleep, soreness, energy.' : 'From your own answers today. Not a medical measure.'}</T></View>
      </Panel>
      <Panel onPress={() => go('/bodyweight')} label="Bodyweight">
        <T k="label">Bodyweight</T>
        <T k="num" size={40}>{b.latest ? fmt(b.latest.kg, u) : '–'}</T>
        <T k="small">{b.weekAvg ? `7-day average ${fmt(r1(b.weekAvg), u)}` : 'Log your first weigh-in'}{b.ratePerWeek !== null ? `, ${b.ratePerWeek >= 0 ? '+' : ''}${fmt(r1(b.ratePerWeek), u)} a week` : ''}</T>
      </Panel>
    </Cols>
  );
}
function RecentRecords() {
  const d = useData();
  const u = useUnit();
  const list = d.records.events.slice(-4).reverse();
  return (
    <View>
      <Head right={<Btn title="All" kind="ghost" small onPress={() => go('/records')} />}>Recent records</Head>
      {list.length ? <List>{list.map((e, i) => <Row key={e.id} title={recordTitle(e)} sub={`${ago(e.date, d.now)}, +${fmt(r1(e.kg - e.previous), u)}`} icon="trophy" color={e.lift ? LIFT_TEXT[e.lift] : c.silver} right={<T k="num" size={22}>{fmt(e.kg, u)}</T>} last={i === list.length - 1} />)}</List> : <Empty icon="trophy" title="No records yet" text="Your first entry for a lift sets the mark. Beat it and it lands here." />}
    </View>
  );
}
function RecentAchievements() {
  const d = useData();
  const list = Object.values(d.db.unlocked).sort((a, b) => b.date - a.date).slice(0, 5).map((x) => ACHIEVEMENT_BY_ID[x.id]).filter(Boolean);
  return (
    <View>
      <Head right={<Btn title="All" kind="ghost" small onPress={() => go('/achievements')} />}>Recent achievements</Head>
      {list.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {list.map((a) => <Pressable key={a.id} onPress={() => go('/achievements')} accessibilityRole="button" accessibilityLabel={a.title} style={{ alignItems: 'center', width: 100, gap: 4 }}><Image source={badges[a.badge]} style={{ width: 84, height: 84 }} contentFit="contain" alt="" /><T k="label" center color={c.silver} numberOfLines={2}>{a.title}</T></Pressable>)}
        </View>
      ) : <Empty icon="star" title="Nothing unlocked yet" text="Your first session unlocks the first badge." />}
    </View>
  );
}

function Customize({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cards = usePrefs().cards;
  const label = (id: string) => DASH_CARDS.find((x) => x.id === id)?.label ?? id;
  const move = (i: number, by: number) => {
    const n = [...cards];
    const [x] = n.splice(i, 1);
    n.splice(i + by, 0, x);
    setPrefs({ cards: n });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Arrange dashboard">
      {cards.map((x, i) => (
        <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: c.line }}>
          <View style={{ flex: 1 }}><ToggleRow title={label(x.id)} value={!x.hidden} onChange={(v) => setPrefs({ cards: cards.map((y) => (y.id === x.id ? { ...y, hidden: !v } : y)) })} last /></View>
          <IconBtn name="up" label={`Move ${label(x.id)} up`} disabled={i === 0} onPress={() => move(i, -1)} />
          <IconBtn name="down" label={`Move ${label(x.id)} down`} disabled={i === cards.length - 1} onPress={() => move(i, 1)} />
        </View>
      ))}
    </Sheet>
  );
}

const CARDS: Record<string, () => React.ReactNode> = {
  today: () => <Today />, lifts: () => <Cols min={250}>{LIFTS.map((l) => <LiftCard key={l} lift={l} />)}</Cols>, scores: () => <Scores />, coach: () => <CoachCard />, week: () => <Week />, missions: () => <Missions />,
  chart: () => <Chart />, cycle: () => <CycleCard />, recovery: () => <RecoveryCard />, records: () => <RecentRecords />, achievements: () => <RecentAchievements />,
};
const HALF = new Set(['missions', 'records', 'achievements', 'coach', 'today']);

export default function Home() {
  const cards = usePrefs().cards.filter((x) => !x.hidden);
  const [edit, setEdit] = useState(false);
  const { inner } = useLayout();
  const rows: string[][] = [];
  // On wide screens, smaller cards that follow each other share a row.
  for (const x of cards) {
    const last = rows[rows.length - 1];
    if (inner >= 900 && last && last.length === 1 && HALF.has(last[0]) && HALF.has(x.id)) last.push(x.id);
    else rows.push([x.id]);
  }
  return (
    <Screen back={false} hero={<Hero />}>
      <View style={{ height: 0 }} />
      {rows.map((r) => (r.length === 2 ? <Cols key={r.join()} min={380}>{r.map((id) => <View key={id} style={{ flexGrow: 1 }}>{CARDS[id]?.()}</View>)}</Cols> : <View key={r[0]}>{CARDS[r[0]]?.()}</View>))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <Btn title="Enter the virtual gym" icon="cube" kind="ghost" onPress={() => go('/gym')} />
        <Btn title="Arrange dashboard" icon="sort" kind="ghost" onPress={() => setEdit(true)} />
      </View>
      <Customize open={edit} onClose={() => setEdit(false)} />
    </Screen>
  );
}
