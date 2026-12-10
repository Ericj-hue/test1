import { useEffect, useState } from 'react';

import { ReportView } from './coach';
import { Btn, Chips, go, Screen } from '@/components/ui';
import { ymd } from '@/engine';
import { useApp } from '@/store';
import { giveXp } from '@/store/actions';
import { c } from '@/theme';

export default function Reports() {
  const [k, setK] = useState<'week' | 'month'>('week');
  const on = useApp((s) => s.db.profile.me.onboarded);
  useEffect(() => {
    // Opening a report counts as reviewing your week.
    if (on) giveXp('review', ymd(Date.now()));
  }, [on]);
  return (
    <Screen title="Reports" narrow tint={c.orange}>
      <Chips options={[{ v: 'week', label: 'Weekly' }, { v: 'month', label: 'Monthly' }]} value={k} onChange={setK} />
      <ReportView key={k} kind={k} />
      <Btn title="Ask the coach about this" kind="ghost" onPress={() => go('/coach')} />
    </Screen>
  );
}
