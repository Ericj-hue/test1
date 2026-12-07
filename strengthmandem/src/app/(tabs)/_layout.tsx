import { Tabs } from 'expo-router';

import { Icon, type IconName } from '@/components/Icon';
import { color } from '@/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Overview', icon: 'overview' },
  { name: 'analyze', title: 'Analyze', icon: 'analyze' },
  { name: 'science', title: 'Science', icon: 'science' },
  { name: 'performance', title: 'Performance', icon: 'performance' },
  { name: 'profile', title: 'Profile', icon: 'profile' },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.cyan,
        tabBarInactiveTintColor: color.textMuted,
        tabBarStyle: { backgroundColor: color.graphite, borderTopColor: color.line },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color: c }) => <Icon name={t.icon} size={22} tint={c as string} /> }}
        />
      ))}
    </Tabs>
  );
}
