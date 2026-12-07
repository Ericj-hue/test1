import { DarkTheme, Redirect, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { setCustomExercises } from '@/data/exercises';
import { useAutoBackup } from '@/services/cloud';
import { useReminderTaps } from '@/services/reminders';
import { useStore } from '@/store';
import { color } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const openFromReminder = (url: string) => router.push(url as never);
const recordBackup = (r: { updatedAt: string } | Error) => {
  if (!(r instanceof Error)) useStore.getState().updateSettings({ lastBackupAt: r.updatedAt });
};

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: color.obsidian, card: color.graphite, text: color.text, border: color.line, primary: color.cyan },
};

export default function RootLayout() {
  const hydrated = useStore((s) => s.hydrated);
  const onboarded = useStore((s) => s.onboarded);
  const custom = useStore((s) => s.customExercises);
  const reduceMotion = useStore((s) => s.settings.reduceMotion);
  const segments = useSegments();
  useReminderTaps(openFromReminder);
  const autoBackup = useStore((s) => s.settings.autoBackup ?? false);
  useAutoBackup(autoBackup, recordBackup);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(color.obsidian).catch(() => {});
  }, []);

  useEffect(() => {
    if (hydrated) void SplashScreen.hideAsync().catch(() => {});
  }, [hydrated]);

  // Custom exercises live in the store; the library reads them from here.
  setCustomExercises(
    custom.map((c) => ({
      id: c.id,
      name: c.name,
      group: c.group as never,
      pattern: 'isolation',
      equipment: c.equipment as never,
      category: 'compound',
      difficulty: 1,
      primary: c.primary,
      secondary: [],
      purpose: [],
      instructions: c.notes ? [c.notes] : [],
      mechanics: '',
      errors: [],
      variations: [],
      applications: '',
      custom: true,
    })),
  );

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: color.obsidian }} />;

  const inOnboarding = segments[0] === 'onboarding';
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        {!onboarded && !inOnboarding && <Redirect href="/onboarding" />}
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.obsidian }, animation: reduceMotion ? 'none' : 'fade_from_bottom' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          <Stack.Screen name="assistant" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        </Stack>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
