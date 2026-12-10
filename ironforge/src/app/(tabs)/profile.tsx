import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { badges } from '@/art';
import { Avatar, SCENES } from '@/components/avatar/Avatar';
import { EXPERIENCE, GOALS } from '@/components/ProfileForm';
import { Bar, Btn, Cols, confirm, go, Grid, Head, List, Panel, Row, Screen, T, Tag } from '@/components/ui';
import { dots, fmt, fmtBig, ipfGl, isHard, LIFT_SHORT, LIFTS, rankFor, tonnage, totalXp, wilks, wilks2 } from '@/engine';
import { signOut, useAccount, client } from '@/services/account';
import { get, useApp, useData, useProfile, useUnit } from '@/store';
import { bodyweightNow, doneWorkouts } from '@/store/actions';
import { c, gradient, LIFT_TEXT, useLayout } from '@/theme';

export default function Profile() {
  const d = useData();
  const u = useUnit();
  const me = useProfile();
  const user = useAccount((s) => s.user);
  const space = useApp((s) => s.space);
  const pending = useApp((s) => s.pending);
  const err = useApp((s) => s.syncError);
  const { wide, gutter } = useLayout();
  const xp = totalXp(Object.values(d.db.xp));
  const { rank, next, progress } = rankFor(xp);
  const bw = bodyweightNow(d.db);
  const t = d.records.total;
  const ok = bw && t && me.sex;
  const ws = doneWorkouts(d.db);
  const age = me.birthYear ? new Date().getFullYear() - me.birthYear : null;
  const scene = SCENES[me.avatar.scene] ?? SCENES.forge;
  return (
    <Screen back={false} tint={scene.rim} hero={
      <View style={{ minHeight: wide ? 460 : 610, justifyContent: 'flex-end' }}>
        <Image source={scene.art} style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} contentFit="cover" blurRadius={4} alt="" />
        <View style={[StyleSheet.absoluteFill, gradient('linear-gradient(180deg, rgba(8,9,11,0.35) 0%, rgba(8,9,11,0.1) 45%, #08090B 100%)')]} />
        <View style={wide ? { position: 'absolute', right: 20, top: 10, bottom: 0, width: '48%' } : { position: 'absolute', left: 0, right: 0, top: 24, height: 360 }}><Avatar look={me.avatar} style={{ flex: 1 }} /></View>
        <View style={{ paddingHorizontal: gutter, paddingBottom: 14, gap: 6, width: wide ? '52%' : '100%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {me.photo ? <Image source={me.photo} style={{ width: 62, height: 62, borderRadius: 4 }} contentFit="cover" alt="Your photo" /> : null}
            <Image source={badges[rank.badge]} style={{ width: 62, height: 62 }} contentFit="contain" alt="" />
            <View style={{ flex: 1 }}><T k="h1">{me.name || 'Athlete'}</T><T k="h3" color={rank.color}>{rank.name}</T></View>
          </View>
          <Bar value={progress} color={rank.color} />
          <T k="small">{xp.toLocaleString('en')} XP{next ? `, ${(next.xp - xp).toLocaleString('en')} to ${next.name}` : ''}</T>
          <T k="small" color={c.silver}>{[age && `${age} years`, me.heightCm && `${me.heightCm} cm`, bw && fmt(bw, u), me.weightClass && `${me.weightClass} kg class`, me.country, me.experience && EXPERIENCE[me.experience], me.trainingYears && `${me.trainingYears} years training`].filter(Boolean).join('  |  ')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}><Btn small title="Edit profile" icon="edit" kind="ghost" onPress={() => go('/athlete/edit')} /><Btn small title="Customise athlete" icon="cube" kind="ghost" onPress={() => go('/avatar')} /></View>
        </View>
      </View>
    }>
      <Grid min={108} cells={[
        { label: 'SBD total', value: t ? fmt(t, u) : '–', color: c.orange }, ...LIFTS.map((l) => ({ label: LIFT_SHORT[l], value: d.records.best[l] ? fmt(d.records.best[l]!.kg, u) : '–', color: LIFT_TEXT[l], onPress: () => go(`/lift/${l}`) })),
        { label: 'DOTS', value: ok ? dots(me.sex!, bw, t).toFixed(1) : '–' }, { label: 'IPF GL', value: ok ? ipfGl(me.sex!, bw, t, me.equipment ?? 'raw').toFixed(1) : '–' }, { label: d.prefs.wilksVersion === 'wilks' ? 'Wilks' : 'Wilks-2', value: ok ? (d.prefs.wilksVersion === 'wilks' ? wilks : wilks2)(me.sex!, bw, t).toFixed(1) : '–' },
        { label: 'Sessions', value: String(ws.length) }, { label: 'Lifetime records', value: String(d.records.events.length) }, { label: 'Achievements', value: String(Object.keys(d.db.unlocked).length), onPress: () => go('/achievements') }, { label: `Lifted (${u})`, value: fmtBig(tonnage(d.sets.filter((s) => isHard(s.set))), u) },
      ]} />
      {me.goals.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{me.goals.map((g) => <Tag key={g} color={c.orange}>{GOALS[g as keyof typeof GOALS] ?? g}</Tag>)}</View> : null}
      <Cols min={340}>
        <View>
          <Head>Account</Head>
          <List>
            {user && space !== 'demo' ? (
              <>
                <Row icon="cloud" title={user.email} sub={err ? err : pending ? `${pending} change${pending === 1 ? '' : 's'} waiting to sync` : 'Everything is backed up'} onPress={() => go('/account')} />
                <Row icon="users" title="Community" sub="Friends, groups, leaderboards" onPress={() => go('/community')} />
                <Row icon="lock" title="Log out" sub="Your training stays in your account" onPress={() => void confirm('Log out?', pending ? 'Some changes have not synced yet. They stay on this device and sync when you log back in.' : undefined, 'Log out').then((y): unknown => y && signOut().then(() => router.replace('/welcome')))} last />
              </>
            ) : (
              <>
                <Row icon="cloud" title={client ? 'Create an account or log in' : 'On this device only'} sub={client ? 'Back up and use on any device. Optional.' : 'Online accounts are not set up in this build'} onPress={client && space !== 'demo' ? () => go('/auth') : undefined} />
                <Row icon="users" title="Community" sub="Friends, groups, leaderboards" onPress={() => go('/community')} last={space === 'demo'} />
                {space !== 'demo' ? <Row icon="eye" title="Explore the sample athlete" sub="Opens separately. Your own data is untouched." onPress={() => void get().startDemo().then(() => router.replace('/'))} last /> : null}
              </>
            )}
          </List>
        </View>
        <View>
          <Head>Settings</Head>
          <List>
            <Row icon="target" title="Goals" onPress={() => go('/goals')} />
            <Row icon="gear" title="App settings" sub="Units, formulas, sound, graphics, backup" onPress={() => go('/settings')} />
            <Row icon="plate" title="Equipment" sub="Bars and plates" onPress={() => go('/equipment')} />
            <Row icon="lock" title="Privacy" sub="What others can see" onPress={() => go('/privacy')} />
            <Row icon="bell" title="Notifications" onPress={() => go('/notifications')} last />
          </List>
        </View>
      </Cols>
      <Panel onPress={() => go('/dna')} label="Strength DNA"><T k="h3">Strength DNA</T><T k="small">Your performance profile on one shareable page</T></Panel>
    </Screen>
  );
}
