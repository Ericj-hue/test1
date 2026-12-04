import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { Btn, Field, Note, Screen, T, toast } from '@/components/ui';
import { resetPassword, signIn, signUp } from '@/services/account';
import { get } from '@/store';

export default function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (pw.length < 8) return setError('The password needs at least 8 characters.');
    setBusy(true);
    try {
      if (mode === 'up' && (await signUp(email, pw)) === 'confirm') {
        setSent(true);
        return;
      }
      if (mode === 'in') await signIn(email, pw);
      toast(mode === 'in' ? 'Welcome back' : 'Account created');
      router.replace(get().db.profile.me.onboarded ? '/' : '/onboarding');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title={mode === 'in' ? 'Log in' : 'Create account'} sub="Back up your training and use it on any device. Everything also works without an account." art={art.profile} narrow>
      {sent ? <Note tone="good" title="Check your email">Open the link we sent to {email.trim()}, then come back and log in.</Note> : null}
      <View style={{ gap: 14 }}>
        <Field label="Email" value={email} onChange={setEmail} auto="email" />
        <Field label="Password" value={pw} onChange={setPw} secure auto={mode === 'in' ? 'password' : 'new-password'} hint={mode === 'up' ? 'At least 8 characters.' : undefined} error={error} />
        <Btn title={mode === 'in' ? 'Log in' : 'Create account'} busy={busy} onPress={() => void submit()} />
        <Btn title={mode === 'in' ? 'Create an account instead' : 'I already have an account'} kind="ghost" onPress={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null); setSent(false); }} />
        {mode === 'in' ? <Btn title="Forgot password" kind="ghost" small onPress={() => { if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your email first, then tap Forgot password.'); resetPassword(email).then(() => toast('If that account exists, a reset email is on its way', 'info'), (e: Error) => setError(e.message)); }} /> : null}
      </View>
      <T k="small">Your training data is private to your account. Nothing is shared unless you turn it on in Privacy.</T>
    </Screen>
  );
}
