import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Badge, Button, Field, IconButton, ListRow, Note, Panel, Row, Screen, T } from '@/components/ui';
import { ask, EXAMPLE_QUESTIONS, type ScientistAnswer } from '@/lib/scientist';
import { useStore } from '@/store';
import { color, space } from '@/theme';

const SECTIONS: [keyof ScientistAnswer, string][] = [
  ['observation', '1 · Observation'],
  ['measurements', '2 · Supporting measurements'],
  ['explanation', '3 · Possible explanation'],
  ['confidence', '4 · Confidence & limitations'],
  ['experiment', '5 · Suggested experiment'],
  ['monitor', '6 · What to monitor'],
];

export default function Assistant() {
  const sessions = useStore((s) => s.sessions);
  const analyses = useStore((s) => s.analyses);
  const settings = useStore((s) => s.settings);
  const [q, setQ] = useState('');
  const [answers, setAnswers] = useState<ScientistAnswer[]>([]);
  const submit = (question: string) => {
    if (!question.trim()) return;
    setAnswers((a) => [ask(question.trim(), { sessions, analyses, settings }), ...a]);
    setQ('');
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen label="AI Strength Scientist" title="Ask about your data" right={<IconButton icon="close" label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}>
        <Note tone="limit">{`Analyses run on this device using only your saved data (${sessions.length} sessions, ${analyses.length} videos). It never invents measurements and does not diagnose injuries. A language-model integration is not configured.`}</Note>
        <Field label="Question" value={q} onChangeText={setQ} placeholder="e.g. Why did my deadlift velocity decrease?" onSubmitEditing={() => submit(q)} returnKeyType="send" />
        <Button title="Analyze" icon="spark" disabled={!q.trim()} onPress={() => submit(q)} />
        {answers.map((a, i) => (
          <Panel key={answers.length - i} accent={a.sufficient ? color.cyan : color.textMuted}>
            <Row>
              <Icon name="spark" size={16} tint={color.cyan} />
              <T v="heading" style={{ flex: 1 }}>{a.question}</T>
              {!a.sufficient && <Badge text="Insufficient data" tone={color.warning} />}
            </Row>
            {SECTIONS.map(([key, label]) => {
              const v = a[key];
              if (Array.isArray(v) && !v.length) return null;
              return (
                <View key={key} style={{ gap: 4 }}>
                  <T v="label" style={{ color: color.ice }}>{label}</T>
                  {Array.isArray(v) ? v.map((m) => <T key={m} v="small" style={{ color: color.textDim }}>{`• ${m}`}</T>) : <T v="body">{String(v)}</T>}
                </View>
              );
            })}
          </Panel>
        ))}
        <View style={{ gap: space.sm }}>
          <T v="label">Example questions</T>
          <Panel>
            {EXAMPLE_QUESTIONS.map((e) => <ListRow key={e} title={e} onPress={() => submit(e)} />)}
          </Panel>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
