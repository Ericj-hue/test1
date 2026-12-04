import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Btn, Field, Loading, Note, Screen, toast } from '@/components/ui';
import { openResetLink, setNewPassword } from '@/services/account';
import { get } from '@/store';

/** Opened from the password reset email. */
export default function Reset() {
  const link = Linking.useLinkingURL();
  const [state, setState] = useState<'checking' | 'ready' | 'bad'>('checking');
  const [why, setWhy] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    openResetLink(link).then(
      (ok) => live && setState(ok ? 'ready' : 'bad'),
      (e: Error) => { if (live) { setWhy(e.message); setState('bad'); } },
    );
    return () => { live = false; };
  }, [link]);
  const submit = async () => {
    setError(null);
    if (pw.length < 8) return setError('The password needs at least 8 characters.');
    if (pw !== pw2) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      await setNewPassword(pw);
      toast('Password changed');
      router.replace(get().db.profile.me.onboarded ? '/' : '/onboarding');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="New password" sub="Choose a new password for your account." narrow>
      {state === 'checking' ? <Loading text="Opening your link" /> : state === 'bad' ? (
        <View style={{ gap: 14 }}>
          <Note tone="warn" title="This link did not work">{why ?? 'It may have expired or already been used. Ask for a new reset email from the log in screen.'}</Note>
          <Btn title="Back to log in" onPress={() => router.replace('/auth')} />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <Field label="New password" value={pw} onChange={setPw} secure auto="new-password" hint="At least 8 characters." />
          <Field label="Repeat it" value={pw2} onChange={setPw2} secure auto="new-password" error={error} />
          <Btn title="Save password" busy={busy} onPress={() => void submit()} />
        </View>
      )}
    </Screen>
  );
}
