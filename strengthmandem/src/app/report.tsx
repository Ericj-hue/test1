import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, ScrollView } from 'react-native';

import { Button, Chips, Note, Panel, Row, Screen, T } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { formatDate } from '@/lib/dates';
import { analysisReport, blockComparison, experimentText, markdownToHtml, strengthReport } from '@/lib/report';
import { alertMsg } from '@/services/dialog';
import { exportPdf, exportTextFile } from '@/services/files';
import { useStore } from '@/store';
import { color } from '@/theme';

type Kind = 'athlete' | 'analysis' | 'block' | 'experiment';

export default function Report() {
  const params = useLocalSearchParams<{ analysis?: string; experiment?: string }>();
  const sessions = useStore((s) => s.sessions);
  const analyses = useStore((s) => s.analyses);
  const experiments = useStore((s) => s.experiments);
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const [kind, setKind] = useState<Kind>(params.analysis ? 'analysis' : params.experiment ? 'experiment' : 'athlete');
  const [analysisId, setAnalysisId] = useState(params.analysis ?? analyses[0]?.id);
  const [experimentId, setExperimentId] = useState(params.experiment ?? experiments[0]?.id);

  const md = useMemo(() => {
    if (kind === 'athlete') return strengthReport(sessions, profile, settings);
    if (kind === 'block') return blockComparison(sessions, settings.formula);
    if (kind === 'analysis') {
      const a = analyses.find((x) => x.id === analysisId);
      return a ? analysisReport(a) : 'No video analysis selected.';
    }
    const e = experiments.find((x) => x.id === experimentId);
    return e ? experimentText(e, sessions, settings.formula) : 'No experiment selected.';
  }, [kind, sessions, profile, settings, analyses, analysisId, experiments, experimentId]);

  const title = md.split('\n')[0].replace(/^# /, '');
  const share = async (fmt: 'md' | 'html' | 'pdf') => {
    try {
      const name = `strengthmandem-${kind}-${new Date().toISOString().slice(0, 10)}.${fmt}`;
      if (fmt === 'pdf') await exportPdf(name, markdownToHtml(md, title));
      else await exportTextFile(name, fmt === 'md' ? md : markdownToHtml(md, title), fmt === 'md' ? 'text/markdown' : 'text/html');
    } catch (e) {
      alertMsg('Export failed', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen back label="Reports" title="Generate a report">
      <Chips options={[{ value: 'athlete', label: 'Athlete performance' }, { value: 'analysis', label: 'Lift analysis' }, { value: 'block', label: 'Block comparison' }, { value: 'experiment', label: 'Experiment' }]} selected={[kind]} onToggle={(v) => setKind(v as Kind)} />
      {kind === 'analysis' && analyses.length > 0 && (
        <Chips options={analyses.slice(-6).reverse().map((a) => ({ value: a.id, label: `${exerciseName(a.exerciseId)} ${formatDate(a.createdAt)}` }))} selected={analysisId ? [analysisId] : []} onToggle={setAnalysisId} />
      )}
      {kind === 'experiment' && experiments.length > 0 && (
        <Chips options={experiments.map((e) => ({ value: e.id, label: e.question.slice(0, 40) }))} selected={experimentId ? [experimentId] : []} onToggle={setExperimentId} />
      )}
      <Panel label="Preview">
        <ScrollView horizontal focusable>
          <T v="mono" selectable style={{ color: color.textDim, fontSize: 11, lineHeight: 16 }}>{md}</T>
        </ScrollView>
      </Panel>
      <Button icon="share" title="Save as PDF" onPress={() => share('pdf')} />
      <Row>
        <Button style={{ flex: 1 }} variant="secondary" title="Share HTML" onPress={() => share('html')} />
        <Button style={{ flex: 1 }} variant="secondary" title="Share Markdown" onPress={() => share('md')} />
      </Row>
      <Note tone="limit">{`${Platform.OS === 'web' ? 'On the web, PDF opens your browser’s print dialog: choose “Save as PDF”. ' : ''}Video frames and charts are not included in reports yet.`}</Note>
    </Screen>
  );
}
