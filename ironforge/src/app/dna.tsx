import { useRef, type ComponentRef } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { LineChart, Radar, ShareBar } from '@/components/charts';
import { Wordmark } from '@/components/Nav';
import { COL } from './(tabs)/stats';
import { Btn, Cols, Empty, go, Grid, Head, List, Panel, Row, Screen, T, toast } from '@/components/ui';
import { byLift, e1Series, fmt, fromKg, LIFT_NAME, LIFT_SHORT, LIFTS, liftShare, r1, strengthDna, trend } from '@/engine';
import { outcomeText, shareImage } from '@/services/share';
import { useData, useUnit } from '@/store';
import { bodyweightNow } from '@/store/actions';
import { c, LIFT_COLOR, LIFT_TEXT } from '@/theme';

export default function Dna() {
  const d = useData();
  const u = useUnit();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const x = strengthDna(d.sets, d.ex, d.over, d.prefs.weeklyTarget, d.now);
  const bw = bodyweightNow(d.db);
  const recent = d.sets.filter((s) => s.at > d.now - 84 * 86400000);
  if (!x.enough) return <Screen title="Strength DNA" narrow art={art.stats}><Empty icon="dna" title="Not enough data yet" text="Log about twenty sets and your profile takes shape. Nothing is guessed." action="Train" onPress={() => go('/train')} /></Screen>;
  return (
    <Screen title="Strength DNA" sub="Measured against your own best and targets, never against other people." art={art.stats}>
      <View ref={ref} collapsable={false} style={{ backgroundColor: c.bg, gap: 14, padding: 2 }}>
        <Panel accent={c.orange} style={{ alignItems: 'center', gap: 4 }}>
          <Wordmark size={18} />
          <Radar axes={x.axes} size={300} />
          <T k="h2">{d.profile?.name}</T>
          <T k="small">Total {d.records.total ? fmt(d.records.total, u) : '–'}{bw ? `, ${fmt(bw, u)} bodyweight` : ''}</T>
        </Panel>
        <Grid cells={LIFTS.map((l) => ({ label: `${LIFT_SHORT[l]}, times bodyweight`, value: bw && d.records.best[l] ? `${(d.records.best[l]!.kg / bw).toFixed(2)}x` : '–', sub: d.records.best[l] ? fmt(d.records.best[l]!.kg, u) : undefined, color: LIFT_TEXT[l] }))} />
      </View>
      <Btn title="Share profile" icon="share" kind="ghost" onPress={() => void shareImage(ref, 'ironforge-dna').then((o) => { const t = outcomeText(o); if (t) toast(t); })} style={{ alignSelf: 'flex-start' }} />
      <View><Head>What each axis means</Head><List>{x.axes.map((a, i) => <Row key={a.label} title={a.label} sub={a.text} right={<T k="num" size={20}>{Math.round(a.value * 100)}</T>} last={i === x.axes.length - 1} />)}</List></View>
      <Cols min={340}>
        <View><Head sub="Last 12 weeks">Volume mix</Head><Panel><ShareBar data={liftShare(recent, d.ex).map((q) => ({ label: q.key === 'accessory' ? 'Accessories' : LIFT_SHORT[q.key], value: q.kg, color: COL[q.key], text: `${q.sets} sets` }))} /></Panel></View>
        <View><Head>Lift trends</Head><List>{LIFTS.map((l, i) => { const t = trend(d.sets.filter(byLift(d.ex, l, true)), 12, d.now); return <Row key={l} icon={l} color={LIFT_TEXT[l]} title={LIFT_NAME[l]} sub={t.verdict === 'unknown' ? 'Needs more sessions' : `${t.perWeek >= 0 ? '+' : ''}${fmt(r1(t.perWeek), u)} a week over 12 weeks`} right={<T k="strong">{t.verdict === 'unknown' ? '–' : `${t.pct >= 0 ? '+' : ''}${t.pct.toFixed(1)}%`}</T>} onPress={() => go(`/lift/${l}`)} last={i === 2} />; })}</List></View>
      </Cols>
      <View><Head>Lifetime progression</Head><Panel><LineChart unit={u} series={LIFTS.map((l) => ({ id: l, label: LIFT_SHORT[l], color: LIFT_COLOR[l], points: e1Series(d.sets.filter(byLift(d.ex, l, true)), 'month', u).map((p) => ({ ...p, y: fromKg(p.y, u) })) }))} /></Panel></View>
    </Screen>
  );
}
