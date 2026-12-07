import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { allExercises, type MuscleGroup } from '@/data/exercises';
import { color, space } from '@/theme';

import { Field, IconButton, ListRow, Segmented, T } from './ui';

const GROUPS: { value: MuscleGroup | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'legs', label: 'Legs' },
  { value: 'chest', label: 'Chest' },
  { value: 'back', label: 'Back' },
  { value: 'shoulders', label: 'Delts' },
  { value: 'arms', label: 'Arms' },
];

export function ExercisePicker({ visible, onClose, onPick, onlyVideo }: { visible: boolean; onClose: () => void; onPick: (id: string) => void; onlyVideo?: boolean }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const list = useMemo(
    () =>
      allExercises().filter(
        (e) => (!onlyVideo || e.videoSupported || e.custom) && (group === 'all' || e.group === group) && e.name.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [q, group, onlyVideo],
  );
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <View style={{ flex: 1, backgroundColor: color.obsidian, paddingTop: insets.top + space.md, paddingHorizontal: space.lg, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T v="title" style={{ flex: 1 }}>Select exercise</T>
          <IconButton icon="close" label="Close" onPress={onClose} />
        </View>
        <Field label="Search" value={q} onChangeText={setQ} placeholder="e.g. pause squat" autoFocus />
        <Segmented options={GROUPS} value={group} onChange={setGroup} />
        <FlatList
          data={list}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
          renderItem={({ item }) => (
            <Pressable>
              <ListRow
                title={item.name}
                subtitle={`${item.category}${item.family ? ' · ' + item.family : ''} · ${item.equipment}`}
                onPress={() => {
                  onPick(item.id);
                  onClose();
                }}
              />
            </Pressable>
          )}
          ListEmptyComponent={<T v="small">No exercise matches. You can add custom exercises in Science → Exercise library.</T>}
        />
      </View>
    </Modal>
  );
}
