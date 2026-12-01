import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';

import { useConfirm } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { importDeviceMatches, useAccount } from '@/store/account';
import { countGuestMatches } from '@/store/sync';
import { plural } from '@/utils/format';

/** Accounts already asked about matches saved on this device before logging in. */
const ASKED_KEY = 'snooker/account-import-asked';

/** Offers to move matches scored before there were accounts. Asks each person once. */
export function GuestImport() {
  const userId = useAccount((state) => state.user?.id ?? null);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const count = await countGuestMatches(AsyncStorage);
      const asked = ((await AsyncStorage.getItem(ASKED_KEY)) ?? '').split(',');
      if (cancelled || count === 0 || asked.includes(userId)) return;
      await AsyncStorage.setItem(ASKED_KEY, [...asked.filter(Boolean), userId].join(','));
      const yes = await confirm({
        title: 'Add the matches on this phone?',
        message: `${plural(count, 'match', 'matches')} were saved on this phone before you logged in. Add them to your account? Only do this if they are yours.`,
        confirmLabel: 'Add them',
        cancelLabel: 'No',
      });
      if (!yes) return;
      await importDeviceMatches();
      toast.show({ message: 'Matches added to your account' });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, confirm, toast]);

  return null;
}
