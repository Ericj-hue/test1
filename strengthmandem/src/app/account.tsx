import { useCallback, useEffect, useState } from 'react';

import { Badge, Button, Field, Note, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { formatDate, relativeDay } from '@/lib/dates';
import {
  backupInfo,
  cloudConfigured,
  deleteAccount,
  deleteBackup,
  downloadBackup,
  signIn,
  signOut,
  signUp,
  uploadBackup,
  useSession,
  type BackupInfo,
} from '@/services/cloud';
import { alertMsg, confirmMsg } from '@/services/dialog';
import { exportableData, useStore } from '@/store';
import { color } from '@/theme';

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function AccountScreen() {
  const session = useSession();

  if (!cloudConfigured) {
    return (
      <Screen back label="Account" title="Accounts & cloud backup">
        <Panel>
          <Row><Badge text="Not configured" tone={color.textMuted} /></Row>
          <T v="body">This build has no cloud service connected, so there are no accounts. All your data is stored on this device and you can export it any time from Settings.</T>
          <T v="small">For developers: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY and apply supabase/migrations to turn this on.</T>
        </Panel>
      </Screen>
    );
  }
  return (
    <Screen back label="Account" title="Accounts & cloud backup">
      {session === undefined ? <T v="small">Loading…</T> : session ? <SignedIn email={session.user.email ?? 'your account'} /> : <SignInForm />}
    </Screen>
  );
}

function SignInForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return alertMsg('Check your email', 'Enter a valid email address.');
    if (password.length < 8) return alertMsg('Password too short', 'Use at least 8 characters.');
    setBusy(true);
    try {
      if (mode === 'in') await signIn(email, password);
      else if (await signUp(email, password)) alertMsg('Confirm your email', 'We sent a confirmation link. Open it, then sign in here.');
    } catch (e) {
      alertMsg(mode === 'in' ? 'Sign-in failed' : 'Sign-up failed', errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Panel>
        <Segmented options={[{ value: 'in', label: 'Sign in' }, { value: 'up', label: 'Create account' }]} value={mode} onChange={setMode} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'in' ? 'current-password' : 'new-password'} textContentType={mode === 'in' ? 'password' : 'newPassword'} hint={mode === 'up' ? 'At least 8 characters.' : undefined} />
        <Button title={busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'} onPress={submit} disabled={busy} />
      </Panel>
      <Note>An account is optional. It lets you back up your training log and measurements and restore them on another phone. Videos are never uploaded.</Note>
    </>
  );
}

function SignedIn({ email }: { email: string }) {
  const autoBackup = useStore((s) => s.settings.autoBackup ?? false);
  const lastBackupAt = useStore((s) => s.settings.lastBackupAt);
  const updateSettings = useStore((s) => s.updateSettings);
  const importData = useStore((s) => s.importData);
  const [info, setInfo] = useState<BackupInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    backupInfo().then(setInfo, () => setInfo(null));
  }, []);
  useEffect(refresh, [refresh, lastBackupAt]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      alertMsg('Something went wrong', errText(e));
    } finally {
      setBusy(false);
    }
  };

  const backUp = () =>
    run(async () => {
      const r = await uploadBackup(exportableData());
      updateSettings({ lastBackupAt: r.updatedAt });
      setInfo(r);
    });

  const restore = () =>
    confirmMsg('Restore from cloud?', 'Data on this device will be replaced by your cloud backup. Videos on this device are not affected.', () =>
      run(async () => {
        const data = await downloadBackup();
        if (!data) return alertMsg('No backup yet', 'Back up from a device first.');
        importData({ ...data, settings: { ...data.settings, lastBackupAt: useStore.getState().settings.lastBackupAt } });
        alertMsg('Restored', `${data.sessions.length} sessions restored.`);
      }), 'Restore');

  return (
    <>
      <Panel label="Signed in">
        <T v="heading">{email}</T>
        <Button small variant="secondary" title="Sign out" onPress={() => run(signOut)} disabled={busy} />
      </Panel>

      <Panel label="Cloud backup">
        {info === undefined ? (
          <T v="small">Checking your backup…</T>
        ) : info ? (
          <T v="body">{`Last backup ${relativeDay(info.updatedAt)} (${formatDate(info.updatedAt)}): ${info.sessions} sessions, ${info.analyses} video analyses.`}</T>
        ) : (
          <T v="body">No backup yet.</T>
        )}
        <Row>
          <Button style={{ flex: 1 }} title="Back up now" icon="share" onPress={backUp} disabled={busy} />
          <Button style={{ flex: 1 }} variant="secondary" title="Restore" onPress={restore} disabled={busy || !info} />
        </Row>
        <Segmented label="Automatic backup" options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'After changes' }]} value={autoBackup ? 'on' : 'off'} onChange={(v) => updateSettings({ autoBackup: v === 'on' })} />
        <T v="small">Backups hold your profile, sessions, measurements, experiments and recovery entries. Videos stay on this device. Only you can read your backup. Sharing with a coach is not built yet.</T>
      </Panel>

      <Panel label="Delete">
        <Button variant="secondary" title="Delete cloud backup" disabled={busy || !info} onPress={() => confirmMsg('Delete cloud backup?', 'Your backup is removed from the server. Data on this device is kept.', () => run(async () => { await deleteBackup(); updateSettings({ lastBackupAt: undefined }); setInfo(null); }), 'Delete')} />
        <Button variant="danger" title="Delete account" disabled={busy} onPress={() => confirmMsg('Delete your account?', 'Your account and cloud backup are permanently deleted. Data on this device is kept.', () => run(async () => { await deleteAccount(); updateSettings({ lastBackupAt: undefined, autoBackup: false }); alertMsg('Account deleted', 'Your account and cloud backup were deleted.'); }), 'Delete account')} />
      </Panel>
    </>
  );
}
