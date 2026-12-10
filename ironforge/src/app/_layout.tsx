import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { SairaCondensed_600SemiBold } from '@expo-google-fonts/saira-condensed/600SemiBold';
import { SairaCondensed_700Bold } from '@expo-google-fonts/saira-condensed/700Bold';
import { SairaCondensed_800ExtraBold } from '@expo-google-fonts/saira-condensed/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname, type ErrorBoundaryProps, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CelebrationHost } from '@/components/Celebration';
import { Rail } from '@/components/Nav';
import { Btn, Overlays, T, toast } from '@/components/ui';
import { startAccount } from '@/services/account';
import { onReminderTap, syncReminders } from '@/services/notify';
import { appStore, useApp } from '@/store';
import { checkProgress } from '@/store/actions';
import { c, font, useLayout } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
      <T k="h1" center>Something went wrong</T>
      <T k="body" color={c.dim} center style={{ maxWidth: 420 }}>Your training is saved. Try again, and if it keeps happening export a backup from Settings.</T>
      <T k="small" center selectable>{error.message}</T>
      <Btn title="Try again" onPress={() => void retry()} />
    </View>
  );
}

function DemoBar() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: '#2A1A0C', borderBottomWidth: 1, borderColor: 'rgba(249,115,22,0.5)', paddingTop: ins.top, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 14, minHeight: 40 + ins.top }}>
      <T k="small" color="#FFC48F" style={{ flexShrink: 1 }}>Sample athlete. None of this is your data.</T>
      <Pressable accessibilityRole="button" onPress={() => void appStore.getState().openSpace('guest').then(() => router.replace(appStore.getState().db.profile.me.onboarded ? '/' : '/welcome'))} hitSlop={10}>
        <T style={{ fontFamily: font.head, fontSize: 16, color: c.orange }}>Exit demo</T>
      </Pressable>
    </View>
  );
}

function Shell() {
  const { wide } = useLayout();
  const path = usePathname();
  const onboarded = useApp((s) => s.db.profile.me.onboarded);
  const demo = useApp((s) => s.space === 'demo');
  const saveError = useApp((s) => s.saveError);
  const bare = !onboarded || path === '/welcome' || path === '/onboarding' || path === '/auth';
  useEffect(() => {
    if (saveError) toast(saveError, 'bad');
  }, [saveError]);
  useEffect(() => startAccount(), []);
  useEffect(() => {
    if (!onboarded) return;
    checkProgress();
    void syncReminders();
  }, [onboarded]);
  useEffect(() => {
    if (!onboarded) return;
    return onReminderTap((url) => router.push(url as Href));
  }, [onboarded]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {demo ? <DemoBar /> : null}
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {wide && !bare ? <Rail /> : null}
        <View style={{ flex: 1 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade_from_bottom', animationDuration: 180 }}>
            <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          </Stack>
        </View>
      </View>
      <CelebrationHost />
      <Overlays />
    </View>
  );
}

export default function Root() {
  const [loaded, failed] = useFonts({ Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, SairaCondensed_600SemiBold, SairaCondensed_700Bold, SairaCondensed_800ExtraBold });
  const ready = useApp((s) => s.ready);
  useEffect(() => void appStore.getState().init(), []);
  const go = ready && (loaded || !!failed);
  useEffect(() => {
    if (go) void SplashScreen.hideAsync().catch(() => {});
  }, [go]);
  if (!go) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Shell />
    </SafeAreaProvider>
  );
}
