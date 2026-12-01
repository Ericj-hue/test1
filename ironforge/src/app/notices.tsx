import { useEffect } from 'react';

import { Btn, Empty, go, List, Row, Screen, T, confirm } from '@/components/ui';
import { ago } from '@/engine';
import { get, useDb } from '@/store';
import { c } from '@/theme';
import type { IconName } from '@/components/Icon';

const ICON: Record<string, IconName> = { pr: 'trophy', challenge: 'star', meet: 'flag', weekly: 'stats', insight: 'coach' };

export default function Notices() {
  const db = useDb();
  const list = Object.values(db.notices).sort((a, b) => b.date - a.date);
  useEffect(() => () => {
    for (const n of Object.values(get().db.notices)) if (!n.read) get().patch('notices', n.id, { read: true });
  }, []);
  return (
    <Screen title="Notifications" narrow tint={c.orange} right={<Btn small kind="ghost" icon="gear" title="Settings" onPress={() => go('/notifications')} />}>
      {list.length ? (
        <>
          <List>{list.map((n, i) => <Row key={n.id} icon={ICON[n.kind] ?? 'bell'} color={n.read ? c.mute : c.orange} title={n.title} sub={`${n.body}. ${ago(n.date)}`} right={n.read ? undefined : <T k="label" color={c.orange}>New</T>} onPress={n.link ? () => go(n.link!) : undefined} last={i === list.length - 1} />)}</List>
          <Btn title="Clear all" kind="ghost" small onPress={() => void confirm('Clear notifications?', undefined, 'Clear').then((ok) => ok && list.forEach((n) => get().remove('notices', n.id)))} />
        </>
      ) : <Empty icon="bell" title="All quiet" text="Records, missions and coach insights appear here. Choose what you get in settings." />}
    </Screen>
  );
}
