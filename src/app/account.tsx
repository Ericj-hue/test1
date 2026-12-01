import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card, Divider, ListRow, SectionTitle } from '@/components/ui/Controls';
import { useConfirm } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { formatDateTime } from '@/engine';
import { changePassword, deleteAccount, logOut, MIN_PASSWORD, syncNow, unsentChanges, useAccount } from '@/store/account';
import { radius, space, useTheme } from '@/theme';

export default function AccountScreen() {
  const theme = useTheme();
  const user = useAccount((state) => state.user);
  const sync = useAccount((state) => state.sync);
  const lastSyncedAt = useAccount((state) => state.lastSyncedAt);
  const confirm = useConfirm();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user) return <Redirect href="/" />;

  const onSync = async () => {
    const ok = await syncNow();
    toast.show(
      ok
        ? { message: 'Everything is backed up' }
        : { message: 'Could not connect. Your matches are safe on this device.', tone: 'warning' },
    );
  };

  const onPassword = async () => {
    setBusy(true);
    const result = await changePassword(password);
    setBusy(false);
    if (result.ok) {
      setPassword('');
      toast.show({ message: 'Password changed' });
    } else {
      toast.show({ message: result.error, tone: 'warning' });
    }
  };

  const onLogOut = async () => {
    await syncNow();
    const unsent = await unsentChanges();
    const confirmed = await confirm({
      title: 'Log out?',
      message:
        unsent > 0
          ? 'Some changes are not backed up yet. They stay on this device and are sent the next time you log in here.'
          : 'Your matches are backed up. Log in again on any device to see them.',
      confirmLabel: 'Log out',
    });
    if (confirmed) await logOut();
  };

  const onDelete = async () => {
    const confirmed = await confirm({
      title: 'Delete your account?',
      message: 'Your account, matches, players and statistics are removed from every device. This cannot be undone.',
      confirmLabel: 'Delete account',
      destructive: true,
    });
    if (!confirmed) return;
    const result = await deleteAccount();
    if (!result.ok) toast.show({ message: result.error, tone: 'warning' });
  };

  let backup = 'Waiting to back up';
  if (sync === 'syncing') backup = 'Backing up…';
  else if (sync === 'failed') backup = 'Not connected. Changes are saved here and sent later.';
  else if (lastSyncedAt) backup = `Backed up ${formatDateTime(lastSyncedAt)}`;

  return (
    <Screen title="Account">
      <Card style={styles.card}>
        <ListRow icon="user" title={user.name} description={user.email} />
        <Divider />
        <ListRow icon="save" title="Online backup" description={backup} testID="account-backup" />
        <Button label="Back up now" size="sm" onPress={() => void onSync()} disabled={sync === 'syncing'} testID="account-sync" />
      </Card>

      <View style={styles.section}>
        <SectionTitle>Change password</SectionTitle>
        <Card>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder={`New password (at least ${MIN_PASSWORD} characters)`}
            placeholderTextColor={theme.textMuted}
            accessibilityLabel="New password"
            testID="account-password"
            style={[styles.input, { color: theme.text, borderColor: theme.borderStrong, backgroundColor: theme.surfaceRaised }]}
          />
          <Button
            label="Save new password"
            onPress={() => void onPassword()}
            disabled={busy || password.length < MIN_PASSWORD}
            testID="account-save-password"
          />
        </Card>
      </View>

      <Button label="Log out" icon="exit" size="lg" onPress={() => void onLogOut()} testID="account-logout" />
      <Button label="Delete account" icon="trash" variant="ghost" onPress={() => void onDelete()} testID="account-delete" />
      <AppText variant="caption" tone="muted" center>
        Only you can see your matches in the app. The app owner can see your name and email.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  card: { gap: space.sm },
  input: { minHeight: 50, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: 17 },
});
