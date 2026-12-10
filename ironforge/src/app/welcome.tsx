import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { art } from '@/art';
import { Wordmark } from '@/components/Nav';
import { Art, Btn, T } from '@/components/ui';
import { client } from '@/services/account';
import { get, useApp } from '@/store';
import { c, font, useLayout } from '@/theme';

export default function Welcome() {
  const { wide, width, height } = useLayout();
  const ins = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const onboarded = useApp((s) => s.db.profile.me.onboarded);
  if (onboarded) return <Redirect href="/" />;
  const big = Math.min(width * 0.19, 118, height * 0.17);
  return (
    <Art source={wide ? art.hero : art.heroTall} fade={wide ? 'left' : 'bottom'} style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingTop: ins.top + 26, paddingBottom: ins.bottom + 26, paddingHorizontal: wide ? 72 : 22, justifyContent: 'space-between' }}>
        <Wordmark size={30} />
        <View style={{ gap: 18, maxWidth: 620 }}>
          <T style={{ fontFamily: font.black, fontSize: big, lineHeight: big * 0.9, textTransform: 'uppercase' }} accessibilityRole="header">
            Your strength.{'\n'}
            <T style={{ fontFamily: font.black, fontSize: big, color: c.orange }}>Your legacy.</T>
          </T>
          <T k="body" size={17} color={c.silver} style={{ lineHeight: 25, maxWidth: 440 }}>Log squat, bench and deadlift in seconds, see what is really moving, and train with a coach that only speaks from your own numbers.</T>
          <View style={{ gap: 10, maxWidth: 400, marginTop: 6 }}>
            <Btn title="Build my athlete profile" onPress={() => router.push('/onboarding')} />
            {client ? <Btn title="I already have an account" kind="ghost" onPress={() => router.push('/auth')} /> : null}
            <Btn title="Explore with a sample athlete" kind="ghost" busy={busy} onPress={() => { setBusy(true); void get().startDemo().then(() => router.replace('/')); }} />
          </View>
        </View>
      </View>
    </Art>
  );
}
