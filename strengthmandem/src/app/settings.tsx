import { router } from 'expo-router';
import { useState } from 'react';

import { Badge, Button, Chips, Field, IconButton, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { FORMULAS, type OneRmFormula } from '@/lib/strength';
import type { AppData } from '@/store';
import { DEFAULT_SETTINGS, exportableData, useStore } from '@/store';
import { confirmMsg, alertMsg } from '@/services/dialog';
import { deleteAllVideos, exportTextFile } from '@/services/files';
import { TIERS } from '@/data/tiers';
import { DEFAULT_REMINDERS, WEEKDAYS, applyReminders, ensurePermission, remindersSupported, type ReminderSettings } from '@/services/reminders';
import { color } from '@/theme';

const WIDGET_LABEL: Record<string, string> = {
  insight: "Today's insight", lifts: 'Main lifts', readiness: 'Readiness', velocity: 'Recent velocity', analyses: 'Recent analyses',
  trend: 'Performance trends', volume: 'Training volume', program: 'Current program', sessions: 'Recent sessions',
};

export default function Settings() {
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const importData = useStore((s) => s.importData);
  const resetAll = useStore((s) => s.resetAll);
  const counts = { sessions: useStore((s) => s.sessions.length), analyses: useStore((s) => s.analyses.length), recovery: useStore((s) => s.recovery.length) };
  const [importText, setImportText] = useState('');

  const move = (i: number, d: -1 | 1) => {
    const list = [...settings.dashboard];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update({ dashboard: list });
  };

  return (
    <Screen back label="Profile" title="Settings">
      <Panel label="Units & calculations">
        <Segmented label="Units" options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]} value={settings.unit} onChange={(unit) => update({ unit })} />
        <Segmented label="Default 1RM formula" options={(Object.keys(FORMULAS) as OneRmFormula[]).map((f) => ({ value: f, label: FORMULAS[f].name }))} value={settings.formula} onChange={(formula) => update({ formula })} />
        <T v="small">{FORMULAS[settings.formula].note}</T>
        <Row>
          <NumberField style={{ flex: 1 }} label="Velocity-loss threshold" unit="%" value={settings.velocityLossThreshold} onChange={(v) => v && update({ velocityLossThreshold: v })} />
          <NumberField style={{ flex: 1 }} label="Default video fps" value={settings.defaultFps} onChange={(v) => v && update({ defaultFps: Math.round(v) })} />
        </Row>
        <Row>
          {(['squat', 'bench', 'deadlift'] as const).map((f) => (
            <NumberField key={f} style={{ flex: 1 }} label={`MVT ${f}`} unit="m/s" value={settings.mvt[f]} onChange={(v) => v && update({ mvt: { ...settings.mvt, [f]: v } })} />
          ))}
        </Row>
      </Panel>

      <Panel label="Bar & plates (kg)">
        <NumberField label="Bar weight" unit="kg" value={settings.barKg} onChange={(v) => v != null && update({ barKg: v })} />
        {settings.plates.map((p, i) => (
          <Row key={i}>
            <NumberField style={{ flex: 1 }} label="Plate" unit="kg" value={p.weight} onChange={(v) => update({ plates: settings.plates.map((x, j) => (j === i ? { ...x, weight: v ?? 0 } : x)) })} />
            <NumberField style={{ flex: 1 }} label="Count (total)" value={p.count} onChange={(v) => update({ plates: settings.plates.map((x, j) => (j === i ? { ...x, count: Math.max(0, Math.round(v ?? 0)) } : x)) })} />
            <IconButton icon="close" label="Remove plate" tint={color.textMuted} onPress={() => update({ plates: settings.plates.filter((_, j) => j !== i) })} />
          </Row>
        ))}
        <Row>
          <Button small variant="secondary" icon="plus" title="Add plate" onPress={() => update({ plates: [...settings.plates, { weight: 1, count: 2 }] })} />
          <Button small variant="ghost" title="Reset" onPress={() => update({ plates: DEFAULT_SETTINGS.plates, barKg: DEFAULT_SETTINGS.barKg })} />
        </Row>
      </Panel>

      <Panel label="Overview dashboard">
        {settings.dashboard.map((d, i) => (
          <Row key={d.widget}>
            <T v="body" style={{ flex: 1, color: d.visible ? color.text : color.textMuted }}>{WIDGET_LABEL[d.widget]}</T>
            <IconButton icon="back" size={14} label="Move up" onPress={() => move(i, -1)} />
            <IconButton icon="chevron" size={14} label="Move down" onPress={() => move(i, 1)} />
            <Button small variant={d.visible ? 'secondary' : 'ghost'} title={d.visible ? 'Shown' : 'Hidden'} onPress={() => update({ dashboard: settings.dashboard.map((x) => (x.widget === d.widget ? { ...x, visible: !x.visible } : x)) })} />
          </Row>
        ))}
      </Panel>

      <Panel label="Accessibility">
        <Segmented label="Screen transitions" options={[{ value: 'on', label: 'Animated' }, { value: 'off', label: 'Reduced motion' }]} value={settings.reduceMotion ? 'off' : 'on'} onChange={(v) => update({ reduceMotion: v === 'off' })} />
        <T v="small">Text follows your system font size.</T>
      </Panel>

      <Panel label="Privacy">
        <T v="body">All data is stored only on this device. Videos are copied to the app’s private storage and are never uploaded. There is no account, analytics or tracking. Camera access is used only when you record.</T>
        <T v="small">{`Stored: ${counts.sessions} sessions, ${counts.analyses} video analyses, ${counts.recovery} check-ins.`}</T>
      </Panel>

      <Panel label="Your data">
        <Button icon="share" title="Export all data (JSON)" onPress={() => exportTextFile(`strengthmandem-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(exportableData(), null, 2), 'application/json').catch((e) => alertMsg('Export failed', String(e)))} />
        <T v="small">Video files are not included in the export; their analyses (marks and measurements) are.</T>
        <Field label="Import data (paste exported JSON)" value={importText} onChangeText={setImportText} multiline placeholder='{"version":1,…}' />
        <Button variant="secondary" title="Import and replace" disabled={!importText.trim()} onPress={() => {
          try {
            let data: AppData | null = null;
            try { data = JSON.parse(importText) as AppData; } catch { /* reported below */ }
            if (!data || typeof data !== 'object' || data.version !== 1 || !Array.isArray(data.sessions)) {
              throw new Error('This text is not a StrengthMandem export. Paste the whole file from "Export all data (JSON)".');
            }
            const valid = data;
            confirmMsg('Replace all data?', 'Current data on this device will be replaced by the import.', () => { importData(valid); setImportText(''); alertMsg('Imported', `${valid.sessions.length} sessions imported.`); }, 'Replace');
          } catch (e) {
            alertMsg('Import failed', e instanceof Error ? e.message : String(e));
          }
        }} />
        <Button variant="danger" icon="trash" title="Delete all data" onPress={() => confirmMsg('Delete everything?', 'All sessions, analyses, videos, experiments and settings will be permanently deleted from this device.', () => { deleteAllVideos(); resetAll(); router.replace('/onboarding'); }, 'Delete')} />
      </Panel>

      <RemindersPanel />

      <Panel label="Plans">
        <Table head={['', 'Plan', 'Includes']} rows={TIERS.map((t, i) => [i + 1, t.name, t.features.join(', ')])} />
        <Row><Badge text="All features unlocked" tone={color.success} /></Row>
        <T v="small">Plans and allowances are configured in one file (src/data/tiers.ts). No payment system is connected, so nothing is locked. Your own workout data is never locked behind a plan.</T>
      </Panel>
      <Note tone="limit">StrengthMandem v0.1 · local-first build</Note>
    </Screen>
  );
}

function RemindersPanel() {
  const stored = useStore((s) => s.settings.reminders);
  const update = useStore((s) => s.updateSettings);
  const r: ReminderSettings = stored ?? DEFAULT_REMINDERS;
  const [time, setTime] = useState(`${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`);

  const save = async (next: ReminderSettings) => {
    try {
      if (next.enabled && !(await ensurePermission())) {
        alertMsg('Notifications are off', 'Allow notifications for StrengthMandem in your phone’s settings, then turn reminders on again.');
        next = { ...next, enabled: false };
      }
      update({ reminders: next });
      await applyReminders(next);
    } catch (e) {
      alertMsg('Reminders not saved', e instanceof Error ? e.message : String(e));
    }
  };

  if (!remindersSupported) {
    return (
      <Panel label="Reminders">
        <T v="small">Training reminders are available in the iOS and Android app. Browsers are not supported.</T>
      </Panel>
    );
  }
  return (
    <Panel label="Reminders">
      <Segmented options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]} value={r.enabled ? 'on' : 'off'} onChange={(v) => save({ ...r, enabled: v === 'on' })} />
      <Chips
        label="Training days"
        options={WEEKDAYS.map((d) => ({ value: String(d.value), label: d.label }))}
        selected={r.weekdays.map(String)}
        onToggle={(v) => {
          const d = Number(v);
          save({ ...r, weekdays: r.weekdays.includes(d) ? r.weekdays.filter((x) => x !== d) : [...r.weekdays, d].sort() });
        }}
      />
      <Field
        label="Time (24-hour, hh:mm)"
        value={time}
        onChangeText={setTime}
        onBlur={() => {
          const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
          const hour = m ? Number(m[1]) : NaN;
          const minute = m ? Number(m[2]) : NaN;
          if (hour >= 0 && hour < 24 && minute >= 0 && minute < 60) save({ ...r, hour, minute });
          else {
            alertMsg('Check the time', 'Use 24-hour time, for example 17:30.');
            setTime(`${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`);
          }
        }}
      />
      <T v="small">Reminders are scheduled on this phone only. Nothing is sent to a server.</T>
    </Panel>
  );
}

