import { router, type Href } from 'expo-router';

import { ListRow, Panel, Screen, T } from '@/components/ui';
import { allExercises } from '@/data/exercises';
import { useStore } from '@/store';

export default function Science() {
  const analyses = useStore((s) => s.analyses);
  const experiments = useStore((s) => s.experiments);
  return (
    <Screen label="Science" title="Sports science lab">
      <T v="body">Biomechanics, barbell mechanics, exercise science — built on your own measurements.</T>
      <Panel label="Movement">
        <ListRow icon="angle" title="Biomechanics laboratory" subtitle={`Joint angles, bar mechanics and rep-to-rep comparison from ${analyses.length} analysed videos`} onPress={() => router.push('/biomechanics')} />
        <ListRow icon="target" title="Sticking-point analysis" subtitle="Where your lifts slow down, and which variations to test" onPress={() => router.push('/biomechanics?tab=sticking' as Href)} />
        <ListRow icon="ruler" title="Personal movement profile" subtitle="Limb lengths and proportions — compared with you, not a norm" onPress={() => router.push('/biomechanics?tab=profile' as Href)} />
      </Panel>
      <Panel label="Barbell">
        <ListRow icon="performance" title="Velocity laboratory" subtitle="Load-velocity profiles, velocity loss and daily comparison" onPress={() => router.push('/vbt')} />
        <ListRow icon="calc" title="Scientific calculators" subtitle="1RM, RPE, plates, warm-ups, DOTS, Wilks, IPF GL, power and more" onPress={() => router.push('/calculators')} />
      </Panel>
      <Panel label="Knowledge">
        <ListRow icon="book" title="Exercise intelligence library" subtitle={`${allExercises().length} exercises by muscle, pattern and purpose`} onPress={() => router.push('/exercises')} />
        <ListRow icon="flask" title="Training experiment lab" subtitle={`${experiments.filter((e) => e.status === 'running').length} running experiments`} onPress={() => router.push('/experiments')} />
        <ListRow icon="spark" title="AI Strength Scientist" subtitle="Questions answered from your data" onPress={() => router.push('/assistant')} />
      </Panel>
    </Screen>
  );
}
