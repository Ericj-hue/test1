import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { Platform, View } from 'react-native';

import { NumField } from '@/components/ProfileForm';
import { Chips, confirm, go, Head, List, Note, Row, Screen, T, toast, ToggleRow } from '@/components/ui';
import { fmt, FORMULAS, isHard, loggedSets, XP_LABEL, type XpKind } from '@/engine';
import { leaveDevice, syncNow } from '@/services/account';
import { sound } from '@/services/feedback';
import { outcomeText, saveFile } from '@/services/share';
import { get, setPrefs, useApp, useData, usePrefs } from '@/store';
import { c } from '@/theme';

export default function Settings() {
  const p = usePrefs();
  const d = useData();
  const space = useApp((s) => s.space);
  const backup = async () => {
    const t = outcomeText(await saveFile(`ironforge-backup-${new Date().toISOString().slice(0, 10)}.json`, get().exportJson()));
    if (t) toast(t);
  };
  const csv = async () => {
    const q = (s: string | number | undefined) => `"${String(s ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
    const rows = loggedSets(Object.values(d.db.workouts).filter((w) => w.status === 'done')).map((s) => [s.date, s.workout.name, d.ex[s.exerciseId]?.name, s.set.kind, s.set.kg, s.set.reps, s.set.rpe, s.set.rir, isHard(s.set) ? s.set.kg * s.set.reps : 0, s.set.notes].map(q).join(','));
    const t = outcomeText(await saveFile('ironforge-sets.csv', ['Date,Session,Exercise,Type,Weight (kg),Reps,RPE,RIR,Volume (kg),Notes', ...rows].join('\n'), 'text/csv'));
    if (t) toast(t);
  };
  const erase = async () => {
    const acc = space !== 'guest' && space !== 'demo';
    if (acc) await syncNow();
    const left = get().pending;
    const msg = space === 'guest' ? `This cannot be undone. ${Object.keys(d.db.workouts).length} sessions will be deleted. Export a backup first if you are not sure.`
      : acc ? `${left ? `${left} change${left === 1 ? ' has' : 's have'} not synced yet and will be lost. ` : ''}You will be logged out on this device.` : undefined;
    if (!(await confirm(space === 'demo' ? 'Remove sample data?' : 'Erase all data on this device?', msg, 'Erase', true))) return;
    await get().wipe();
    if (acc) await leaveDevice();
    router.replace(acc ? '/welcome' : '/');
  };
  const restore = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const a = r.assets[0];
      const text = Platform.OS === 'web' ? await (a.file ? a.file.text() : (await fetch(a.uri)).text()) : await new File(a.uri).text();
      const n = get().importJson(text);
      toast(n ? `${n} records restored` : 'Nothing newer in that file', 'info');
    } catch (e) {
      toast(e instanceof SyntaxError ? 'That file is not a backup.' : (e as Error).message, 'bad');
    }
  };
  return (
    <Screen title="Settings" narrow tint={c.orange}>
      <View style={{ gap: 10 }}><Head style={{ marginBottom: 2 }}>Units and effort</Head>
        <Chips options={[{ v: 'kg', label: 'Kilograms' }, { v: 'lb', label: 'Pounds' }]} value={p.unit} onChange={(unit) => setPrefs({ unit })} />
        <Chips options={[{ v: 'rpe', label: 'Log RPE' }, { v: 'rir', label: 'Log reps in reserve' }]} value={p.effort} onChange={(effort) => setPrefs({ effort })} />
      </View>
      <List>
        <Row title="Estimated max formula" sub={p.formula === 'custom' ? `Your own: ${p.customFormula}` : `${FORMULAS[p.formula].label}: ${FORMULAS[p.formula].text}`} onPress={() => go('/e1rm')} />
        <Row title="Scores" sub="DOTS, Wilks, IPF GL versions" onPress={() => go('/scores')} last />
      </List>
      <View style={{ gap: 12 }}><Head style={{ marginBottom: 0 }}>Training</Head>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><NumField label="Weekly target" suffix="sessions" value={p.weeklyTarget} lo={1} hi={7} onChange={(n) => n && setPrefs({ weeklyTarget: Math.round(n) })} /></View>
          <View style={{ flex: 1 }}><NumField label="Default rest" suffix="s" value={p.restSec} lo={10} hi={900} onChange={(n) => n && setPrefs({ restSec: Math.round(n) })} /></View>
        </View>
        <List><ToggleRow title="Start rest timer after each set" value={p.autoRest} onChange={(autoRest) => setPrefs({ autoRest })} last /></List>
      </View>
      <View style={{ gap: 12 }}><Head style={{ marginBottom: 0 }}>Sound and display</Head>
        <List>
          <ToggleRow title="Sound effects" sub="Mixes with your music" value={p.sound} onChange={(v) => setPrefs({ sound: v })} />
          <ToggleRow title="Vibration" value={p.haptics} onChange={(haptics) => setPrefs({ haptics })} last />
        </List>
        {p.sound ? <><T k="strong">Volume</T><Chips options={[25, 50, 70, 100].map((v) => ({ v, label: `${v}%` }))} value={p.volume} onChange={(volume) => { setPrefs({ volume }); sound('rest'); }} /></> : null}
        <T k="strong">Record celebrations</T>
        <Chips options={[{ v: 'full', label: 'Full' }, { v: 'reduced', label: 'No animation' }, { v: 'off', label: 'Message only' }]} value={p.celebrate} onChange={(celebrate) => setPrefs({ celebrate })} />
        <T k="strong">Avatar graphics</T>
        <Chips options={[{ v: 'high', label: '3D' }, { v: 'low', label: 'Lighter (picture)' }]} value={p.graphics} onChange={(graphics) => setPrefs({ graphics })} />
      </View>
      <View style={{ gap: 12 }}>
        <Head style={{ marginBottom: 0 }} sub="Set a reward to 0 to turn it off">XP rewards</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{(Object.keys(XP_LABEL) as XpKind[]).map((k) => <View key={k} style={{ flexGrow: 1, flexBasis: 150 }}><NumField label={XP_LABEL[k]} value={p.xp[k]} lo={0} hi={1000} onChange={(n) => setPrefs({ xp: { ...p.xp, [k]: Math.round(n ?? 0) } })} /></View>)}</View>
      </View>
      <View>
        <Head>Your data</Head>
        <List>
          <Row icon="download" title="Export backup" sub="Everything, in one file" onPress={() => void backup()} />
          <Row icon="undo" title="Restore backup" sub="Adds missing records, never overwrites newer ones" onPress={() => void restore()} />
          <Row icon="list" title="Export sets as a spreadsheet" sub="CSV" onPress={() => void csv()} />
          <Row icon="sort" title="Arrange dashboard" sub="At the bottom of Home" onPress={() => go('/')} />
          <Row icon="trash" danger title={space === 'demo' ? 'Remove sample data' : 'Erase this device'} sub={space === 'demo' ? 'Your own data is not affected' : space === 'guest' ? 'Deletes everything saved here' : 'Removes the copy on this device and logs out. Your account keeps what has synced.'} onPress={() => void erase()} last />
        </List>
      </View>
      <Note>IRONFORGE 1.0{appUpdate()}. Working weights are shown in {fmt(2.5, p.unit)} steps unless you change the rounding in a program or your plates.</Note>
    </Screen>
  );
}

/** Which update this copy runs, so people can tell whether a fix has reached them. */
function appUpdate(): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.createdAt) return Platform.OS === 'web' ? '' : ', as installed';
  const d = Updates.createdAt;
  return `, update of ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
