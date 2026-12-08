import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { BarChart, LineChart, Sparkline } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Badge, Button, EmptyState, EstimateTag, IconButton, ListRow, Metric, MetricRow, Note, Panel, Row, Screen, T } from '@/components/ui';
import { exerciseName, FAMILY_LABEL } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { currentE1RM, e1rmHistory, latestTopSet, readiness, totalTonnage, weeklyVolume, workingSets } from '@/lib/analytics';
import { formatDate, isoDay, relativeDay } from '@/lib/dates';
import { generateInsights } from '@/lib/insights';
import type { DashboardWidget, LiftFamily } from '@/lib/types';
import { repMetrics, setSummary } from '@/lib/video';
import { useStore } from '@/store';
import { color, space } from '@/theme';

const FAMILIES: LiftFamily[] = ['squat', 'bench', 'deadlift'];
const EXPERIENCE: Record<string, string> = { 'under-1': '<1 yr', '1-3': '1–3 yrs', '3-5': '3–5 yrs', '5-10': '5–10 yrs', '10-plus': '10+ yrs' };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Overview() {
  const profile = useStore((s) => s.profile);
  const sessions = useStore((s) => s.sessions);
  const analyses = useStore((s) => s.analyses);
  const settings = useStore((s) => s.settings);
  const recovery = useStore((s) => s.recovery);
  const programs = useStore((s) => s.programs);
  const activeProgramId = useStore((s) => s.activeProgramId);
  const u = useUnits();

  const insights = useMemo(() => generateInsights(sessions, analyses, settings.formula), [sessions, analyses, settings.formula]);
  const sortedSessions = useMemo(() => [...sessions].sort((a, b) => b.date.localeCompare(a.date)), [sessions]);
  const program = programs.find((p) => p.id === activeProgramId);
  const today = recovery.find((r) => r.date === isoDay());
  const ready = readiness(recovery, today);

  const widgets: Record<DashboardWidget, React.ReactNode> = {
    insight: (
      <Panel key="insight" label="Today's performance insight" accent={color.cyan} action={<Icon name="spark" size={18} tint={color.cyan} />}>
        {insights.length ? (
          insights.slice(0, 3).map((i) => (
            <View key={i.id} style={{ gap: 4 }}>
              <T v="body" style={{ color: color.text }}>{i.text}</T>
              <T v="small">{i.basis}</T>
            </View>
          ))
        ) : (
          <T v="small">
            No insight yet. Insights appear only when there is enough reliable data — for example three sessions of a lift with velocity at similar loads, or two weeks of logged training.
          </T>
        )}
      </Panel>
    ),
    lifts: (
      <View key="lifts" style={{ gap: space.sm }}>
        <T v="label">Main lifts</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          {FAMILIES.map((f) => {
            const hist = e1rmHistory(sessions, { family: f }, settings.formula);
            const cur = currentE1RM(hist);
            const tested = profile.testedMax[f];
            const top = latestTopSet(sessions, { family: f });
            return (
              <Panel key={f} onPress={() => router.push(`/lift/${f}` as Href)} style={{ flex: 1, minWidth: 160, padding: space.md, gap: space.sm }}>
                <T v="label">{FAMILY_LABEL[f]}</T>
                <Metric label="Est. 1RM" value={cur ? u.show(cur.e1rm, 0) : '—'} unit={u.unit} small />
                <T v="small" numberOfLines={1}>{top ? `Latest ${u.show(top.set.weight)} × ${top.set.reps}` : 'No sessions yet'}</T>
                {tested && <T v="small">{`Tested ${u.w(tested.kg)}`}</T>}
                <Sparkline values={hist.slice(-10).map((h) => h.e1rm)} width={120} />
              </Panel>
            );
          })}
        </View>
      </View>
    ),
    readiness: (
      <Panel key="readiness" label="Readiness" onPress={() => router.push('/recovery')} action={<Icon name="heart" size={18} tint={color.ice} />}>
        {ready ? (
          <MetricRow>
            <Metric label="Today" value={String(ready.score)} unit="/ 100" sub={`vs your last ${ready.baselineDays} check-ins`} tone={ready.score < 40 ? color.warning : color.text} />
            <View style={{ flex: 1, gap: 2 }}>
              {ready.components.slice(0, 4).map((c) => (
                <T key={c.label} v="small">{`${c.label}: ${c.z >= 0 ? '+' : ''}${c.z.toFixed(1)} SD`}</T>
              ))}
            </View>
          </MetricRow>
        ) : (
          <T v="small">{today ? 'Check-in saved. A readiness score needs at least 7 earlier check-ins as your personal baseline.' : 'No check-in today. Log sleep, soreness, energy and stress to build your baseline.'}</T>
        )}
      </Panel>
    ),
    velocity: (() => {
      const recent = sortedSessions.flatMap((s) => workingSets(s).filter((x) => x.repVelocities?.length).map((x) => ({ s, x }))).slice(0, 4);
      return (
        <Panel key="velocity" label="Recent velocity results" onPress={() => router.push('/vbt')}>
          {recent.length ? (
            recent.map(({ s, x }) => (
              <Row key={x.id}>
                <View style={{ flex: 1 }}>
                  <T v="heading" style={{ fontSize: 14 }}>{`${exerciseName(x.exerciseId)} · ${u.w(x.weight)}`}</T>
                  <T v="small">{`${formatDate(s.date)} · ${x.repVelocities!.map((v) => v.toFixed(2)).join(' / ')} m/s`}</T>
                </View>
                <EstimateTag kind={x.velocitySource === 'device' ? 'measured' : 'estimate'} />
              </Row>
            ))
          ) : (
            <T v="small">No velocity recorded yet. Add rep velocities to a set (from a VBT device or video analysis).</T>
          )}
        </Panel>
      );
    })(),
    analyses: (
      <Panel key="analyses" label="Recent lifting analysis" action={<Button small title="All" variant="ghost" onPress={() => router.push('/analyze')} />}>
        {analyses.length ? (
          [...analyses].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((a) => {
            const s = setSummary(repMetrics(a));
            return (
              <ListRow
                key={a.id}
                icon="video"
                title={`${exerciseName(a.exerciseId)}${a.weightKg ? ` · ${u.w(a.weightKg)}` : ''}`}
                subtitle={`${relativeDay(a.createdAt)} · ${s.reps} reps marked${s.velocityLoss != null ? ` · velocity loss ${s.velocityLoss.toFixed(0)}%` : ''}`}
                onPress={() => router.push(`/video/${a.id}` as Href)}
              />
            );
          })
        ) : (
          <T v="small">No videos analysed yet.</T>
        )}
      </Panel>
    ),
    trend: (
      <Panel key="trend" label="Performance trends" title="Estimated 1RM" onPress={() => router.push('/performance')}>
        <LineChart
          area={false}
          inspectable={false}
          yUnit={u.unit}
          series={FAMILIES.map((f) => ({ name: FAMILY_LABEL[f], points: e1rmHistory(sessions, { family: f }, settings.formula).map((p) => ({ x: new Date(p.date).getTime(), y: u.fromKg(p.e1rm) })) }))}
          empty="Log your main lifts over a few sessions to see trends."
        />
        <Row gap={space.md}>
          {FAMILIES.map((f, i) => (
            <Row key={f} gap={4}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: [color.cyan, color.blue, color.violet][i] }} />
              <T v="small">{FAMILY_LABEL[f]}</T>
            </Row>
          ))}
          <EstimateTag kind="estimate" />
        </Row>
      </Panel>
    ),
    volume: (() => {
      const weeks = weeklyVolume(sessions).slice(-8);
      return (
        <Panel key="volume" label="Training volume" onPress={() => router.push('/performance')}>
          <MetricRow>
            <Metric label="This week" value={weeks.length ? u.show(weeks[weeks.length - 1].tonnage, 0) : '0'} unit={u.unit} small />
            <Metric label="All-time tonnage" value={u.show(totalTonnage(sessions), 0)} unit={u.unit} small />
            <Metric label="Sessions" value={String(sessions.length)} small />
          </MetricRow>
          <BarChart height={120} highlightLast bars={weeks.map((w) => ({ label: formatDate(w.week), value: u.fromKg(w.tonnage) }))} />
        </Panel>
      );
    })(),
    program: (
      <Panel key="program" label="Current training program" onPress={() => router.push('/program')}>
        {program ? (
          <>
            <T v="heading">{program.name}</T>
            <T v="small">{`${program.days.length} training days · ${program.days.map((d) => d.name).join(' · ')}`}</T>
          </>
        ) : (
          <T v="small">No program set. Create or import one.</T>
        )}
      </Panel>
    ),
    sessions: (
      <Panel key="sessions" label="Recent training sessions" action={<Button small title="Log" icon="plus" onPress={() => router.push('/session/new')} />}>
        {sortedSessions.length ? (
          sortedSessions.slice(0, 4).map((s) => (
            <ListRow
              key={s.id}
              title={s.title}
              subtitle={`${relativeDay(s.date)} · ${s.exercises.length} exercises · ${u.show(workingSets(s).reduce((t, x) => t + x.weight * x.reps, 0), 0)} ${u.unit}`}
              onPress={() => router.push(`/session/${s.id}` as Href)}
            />
          ))
        ) : (
          <EmptyState icon="flag" title="No sessions logged" body="Your training log powers every chart and insight." action={<Button title="Log first session" onPress={() => router.push('/session/new')} />} />
        )}
      </Panel>
    ),
  };

  return (
    <Screen>
      <Row style={{ paddingTop: space.sm }}>
        <View style={{ flex: 1 }}>
          <T v="label" style={{ color: color.cyan }}>{formatDate(new Date(), 'long')}</T>
          <T v="display">{`${greeting()}, ${profile.displayName || 'Athlete'}`}</T>
        </View>
        <IconButton icon="spark" label="Open AI Strength Scientist" tint={color.cyan} onPress={() => router.push('/assistant')} />
      </Row>

      <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel="Athlete profile">
        <Row wrap gap={space.sm}>
          <Badge text={profile.bodyweightKg ? `BW ${u.w(profile.bodyweightKg)}` : 'BW —'} tone={color.titanium} />
          <Badge text={profile.heightCm ? `${profile.heightCm} cm` : 'Height —'} tone={color.titanium} />
          <Badge text={profile.experience ? EXPERIENCE[profile.experience] : 'Experience —'} tone={color.titanium} />
        </Row>
      </Pressable>

      <Row>
        <Button title="Analyze a lift" icon="video" onPress={() => router.push('/video/new')} style={{ flex: 1 }} />
        <Button title="Log session" icon="plus" variant="secondary" onPress={() => router.push('/session/new')} style={{ flex: 1 }} />
      </Row>

      {settings.dashboard.filter((d) => d.visible).map((d) => widgets[d.widget])}

      <Note tone="limit">Estimated values are labelled. Customise this dashboard in Profile → Settings.</Note>
    </Screen>
  );
}
