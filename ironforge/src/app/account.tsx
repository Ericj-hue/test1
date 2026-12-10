import { router } from 'expo-router';
import { useState } from 'react';

import { Btn, confirm, Empty, Grid, List, Note, Row, Screen, toast } from '@/components/ui';
import { ago } from '@/engine';
import { deleteAccount, syncNow, useAccount } from '@/services/account';
import { useApp } from '@/store';
import { c } from '@/theme';

export default function Account() {
  const user = useAccount((s) => s.user);
  const { pending, syncing, lastSync, syncError, space } = useApp((s) => s);
  const [busy, setBusy] = useState(false);
  if (!user) return <Screen title="Account" narrow><Empty icon="cloud" title="Not signed in" text="Your training is saved on this device." action="Sign in" onPress={() => router.replace('/auth')} /></Screen>;
  return (
    <Screen title="Account" narrow tint={c.orange}>
      <Grid cells={[{ label: 'Waiting to sync', value: String(pending) }, { label: 'Last sync', value: lastSync ? ago(lastSync) : '–' }]} />
      {space !== user.id ? <Note tone="warn">You are viewing data that does not belong to this account, so it is not being synced.</Note> : syncError ? <Note tone="warn" title="Could not sync">{syncError}</Note> : null}
      <Btn title="Sync now" icon="cloud" busy={syncing} onPress={() => void syncNow().then(() => toast('Sync finished', 'info'))} />
      <List>
        <Row title={user.email} sub="Signed in" />
        <Row icon="trash" danger title="Delete account" sub="Removes your account, training and community data from the server and this device" last onPress={() => void confirm('Delete your account?', 'This permanently deletes everything online and on this device. It cannot be undone. Export a backup first if you want to keep your log.', 'Delete', true).then(async (y) => {
          if (!y || busy) return;
          setBusy(true);
          try {
            await deleteAccount();
            toast('Account deleted');
            router.replace('/welcome');
          } catch (e) {
            toast((e as Error).message, 'bad');
          }
          setBusy(false);
        })} />
      </List>
    </Screen>
  );
}
