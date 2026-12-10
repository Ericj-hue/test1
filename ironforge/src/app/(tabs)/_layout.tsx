import { Redirect, Tabs } from 'expo-router';

import { BottomBar } from '@/components/Nav';
import { useApp } from '@/store';
import { c, useLayout } from '@/theme';

export default function TabsLayout() {
  const { wide } = useLayout();
  const onboarded = useApp((s) => s.db.profile.me.onboarded);
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs tabBar={() => (wide ? null : <BottomBar />)} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="train" options={{ title: 'Train' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="records" options={{ title: 'Records' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
