import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BACKGROUNDS } from '@/components/fx/Backdrop';
import { AppText } from '@/components/ui/AppText';
import { Card, Chip, Divider, ListRow, SectionTitle, Segmented, Stepper, SwitchRow } from '@/components/ui/Controls';
import { useConfirm } from '@/components/ui/Dialog';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { backupText, matchesCsv, parseBackup, pickTextFile, saveTextFile } from '@/services/backup';
import { feedback } from '@/services/feedback';
import { pickWallpaper } from '@/services/wallpaper';
import { app, useApp, type BackgroundName, type ThemeName } from '@/store';
import { useAccount } from '@/store/account';
import { gradient, radius, space, THEME_LABELS, THEMES, useTheme } from '@/theme';
import { plural } from '@/utils/format';

const THEME_NAMES = Object.keys(THEME_LABELS) as ThemeName[];
const BACKGROUND_LABELS: Record<BackgroundName, string> = {
  club: 'Club',
  macro: 'Close up',
  arena: 'Arena',
  noir: 'Noir',
  classic: 'Plain',
  custom: 'My photo',
};

export default function SettingsScreen() {
  const theme = useTheme();
  const settings = useApp((state) => state.settings);
  const matchCount = useApp((state) => state.matches.length);
  const update = app().updateSettings;
  const profileCount = useApp((state) => state.profiles.length);
  const user = useAccount((state) => state.user);
  const confirm = useConfirm();
  const toast = useToast();

  const chooseBackground = async (background: BackgroundName) => {
    if (background !== 'custom') {
      update({ background });
      return;
    }
    try {
      const wallpaper = await pickWallpaper(settings.wallpaper);
      if (wallpaper) update({ background: 'custom', wallpaper });
      else if (settings.wallpaper) update({ background: 'custom' });
    } catch {
      toast.show({ message: 'This picture could not be used.', tone: 'warning' });
    }
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const exportData = async (kind: 'backup' | 'csv') => {
    const { settings: s, profiles, matches, tournaments } = app();
    const outcome =
      kind === 'backup'
        ? await saveTextFile(`snooker-backup-${stamp}.json`, backupText({ settings: s, profiles, matches, tournaments }), 'application/json')
        : await saveTextFile(`snooker-matches-${stamp}.csv`, matchesCsv(matches), 'text/csv');
    if (outcome === 'saved') toast.show({ message: 'Saved to your downloads' });
    if (outcome === 'failed') toast.show({ message: 'The file could not be saved.', tone: 'warning' });
  };

  const importData = async () => {
    try {
      const text = await pickTextFile();
      if (text === null) return;
      const backup = parseBackup(text);
      if (!backup) {
        toast.show({ message: 'This is not a Snooker Scoreboard backup.', tone: 'warning' });
        return;
      }
      const ok = await confirm({
        title: 'Add this backup?',
        message: `${plural(backup.matches.length, 'match', 'matches')}, ${plural(backup.profiles.length, 'player')} and ${plural(backup.tournaments.length, 'tournament')} will be added. Nothing already here is removed.`,
        confirmLabel: 'Add backup',
      });
      if (!ok) return;
      app().mergeBackup(backup);
      toast.show({ message: 'Backup added' });
    } catch {
      toast.show({ message: 'The file could not be opened.', tone: 'warning' });
    }
  };

  const clearAll = async () => {
    const confirmed = await confirm({
      title: 'Delete all data?',
      message: `This removes ${plural(matchCount, 'match', 'matches')} and ${plural(profileCount, 'player')} from ${user ? 'your account, on every device,' : 'this device,'} including any match in progress. It cannot be undone.`,
      confirmLabel: 'Delete everything',
      destructive: true,
    });
    if (!confirmed) return;
    app().clearAllData();
    toast.show({ message: 'All data deleted' });
  };

  return (
    <Screen title="Settings">
      <View style={styles.section}>
        <SectionTitle>While scoring</SectionTitle>
        <Card style={styles.card}>
          <SwitchRow
            icon="sound"
            title="Sound effects"
            description="A click for pots, fouls and the end of a turn."
            value={settings.sound}
            onChange={(value) => {
              app().updateSettings({ sound: value });
              if (value) feedback.pot();
            }}
          />
          <Divider />
          <SwitchRow
            icon="phone"
            title="Vibration"
            description="A short buzz to confirm each action."
            value={settings.haptics}
            onChange={(value) => {
              app().updateSettings({ haptics: value });
              if (value) feedback.tap();
            }}
          />
          <Divider />
          <SwitchRow
            icon="screen"
            title="Keep the screen on"
            description="Stops the phone locking during a frame."
            value={settings.keepAwake}
            onChange={(value) => app().updateSettings({ keepAwake: value })}
          />
          <Divider />
          <SwitchRow
            icon="target"
            title="3D table"
            description="Shows the balls left on the table, where there is room."
            value={settings.showTable}
            onChange={(value) => update({ showTable: value })}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Sound and touch</SectionTitle>
        <Card>
          <View style={styles.line}>
            <AppText variant="strong" style={styles.flex}>Volume</AppText>
            <Stepper label="Volume" value={settings.volume} min={10} max={100} step={10} format={(v) => `${v}%`} onChange={(volume) => { update({ volume }); feedback.pot(); }} />
          </View>
          <SwitchRow title="Celebration sounds" description="Big breaks and frame wins." value={settings.celebrationSounds} onChange={(celebrationSounds) => update({ celebrationSounds })} />
          <AppText variant="strong">Vibration strength</AppText>
          <Segmented
            label="Vibration strength"
            value={settings.hapticStrength}
            onChange={(hapticStrength) => { update({ hapticStrength }); feedback.pot(); }}
            options={[{ value: 'light', label: 'Light' }, { value: 'normal', label: 'Normal' }, { value: 'strong', label: 'Strong' }]}
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Background</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.strip}>
          {(Object.keys(BACKGROUND_LABELS) as BackgroundName[]).map((name) => {
            const selected = settings.background === name;
            const source = name === 'classic' ? null : name === 'custom' ? (settings.wallpaper ? { uri: settings.wallpaper } : null) : BACKGROUNDS[name];
            return (
              <Pressable
                key={name}
                onPress={() => void chooseBackground(name)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={BACKGROUND_LABELS[name]}
                testID={`background-${name}`}
                style={[styles.thumb, { borderColor: selected ? theme.accent : theme.border, backgroundColor: theme.surfaceRaised }]}>
                {source ? (
                  <Image source={source} style={styles.thumbImage} resizeMode="cover" />
                ) : (
                  <View style={[styles.thumbImage, name === 'classic' && gradient(`radial-gradient(circle at 50% 30%, ${theme.backdrop[0]}, ${theme.backdrop[2]})`)]} />
                )}
                <View style={styles.thumbLabel}>
                  <AppText style={styles.thumbText} maxFontSizeMultiplier={1}>{BACKGROUND_LABELS[name]}</AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        <Card>
          <View style={styles.line}>
            <AppText variant="strong" style={styles.flex}>Brightness</AppText>
            <Stepper label="Brightness" value={settings.brightness} min={20} max={100} step={10} format={(v) => `${v}%`} onChange={(brightness) => update({ brightness })} />
          </View>
          <View style={styles.line}>
            <AppText variant="strong" style={styles.flex}>Blur</AppText>
            <Stepper label="Blur" value={settings.blur} min={0} max={20} step={2} onChange={(blur) => update({ blur })} />
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Graphics and motion</SectionTitle>
        <Card>
          <AppText variant="strong">3D graphics</AppText>
          <Segmented label="3D graphics" value={settings.graphics} onChange={(graphics) => update({ graphics })} options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
          <AppText variant="strong">Animation</AppText>
          <Segmented label="Animation" value={settings.animation} onChange={(animation) => update({ animation })} options={[{ value: 'off', label: 'Off' }, { value: 'subtle', label: 'Subtle' }, { value: 'full', label: 'Full' }]} />
          <AppText variant="caption" tone="muted">If an older phone feels slow, choose Low and Subtle.</AppText>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Theme</SectionTitle>
        <View style={styles.chips}>
          {THEME_NAMES.map((name) => (
            <View key={name} style={styles.themeRow}>
              <View style={[styles.swatch, { borderColor: THEMES[name].accent, backgroundColor: THEMES[name].bg }]} />
              <Chip label={THEME_LABELS[name]} selected={settings.theme === name} onPress={() => update({ theme: name })} testID={`theme-${name}`} />
            </View>
          ))}
        </View>
        <AppText variant="caption" tone="muted">
          Dark is pure black for dim rooms. Light is easiest to read in daylight.
        </AppText>
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.section}>
          <SectionTitle>Install on your phone</SectionTitle>
          <Card>
            <AppText variant="strong">iPhone or iPad</AppText>
            <AppText tone="dim">{'Open this page in Safari, tap Share, then "Add to Home Screen".'}</AppText>
            <AppText variant="strong">Android</AppText>
            <AppText tone="dim">{'Open the browser menu and choose "Install app" or "Add to Home screen".'}</AppText>
            <AppText variant="caption" tone="muted">
              Once installed it opens full screen and works without an internet connection.
            </AppText>
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Help</SectionTitle>
        <Card style={styles.card}>
          <ListRow
            icon="book"
            title="Rules and scoring guide"
            description="Ball values, fouls, free balls and tie-breaks."
            onPress={() => router.push('/rules')}
            showChevron
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Your data</SectionTitle>
        <Card style={styles.card}>
          {user ? (
            <>
              <ListRow icon="user" title={user.name} description={user.email} onPress={() => router.push('/account')} showChevron testID="settings-account" />
              <Divider />
            </>
          ) : null}
          <ListRow
            icon="save"
            title={user ? 'Backed up to your account' : 'Stored on this device only'}
            description={`${plural(matchCount, 'match', 'matches')} and ${plural(profileCount, 'player')}. Saved automatically after every action.`}
          />
          <Divider />
          <ListRow icon="download" title="Save a backup file" description="Everything, to keep or move to another phone." onPress={() => void exportData('backup')} testID="export-backup" />
          <Divider />
          <ListRow icon="copy" title="Add a backup file" description="Nothing already here is removed." onPress={() => void importData()} testID="import-backup" />
          <Divider />
          <ListRow icon="stats" title="Export matches to a spreadsheet" onPress={() => void exportData('csv')} testID="export-csv" />
          <Divider />
          <ListRow icon="trash" title="Delete all data" destructive onPress={clearAll} testID="clear-data" />
        </Card>
      </View>

      <AppText variant="caption" tone="muted" center>
        Snooker Scoreboard {Constants.expoConfig?.version ?? '1.0.0'}
        {'\n'}Free to use. No adverts, no subscription.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  card: { gap: space.xs, paddingVertical: space.sm },
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bleed: { marginHorizontal: -space.lg },
  strip: { gap: space.sm, paddingHorizontal: space.lg },
  thumb: { width: 92, height: 138, borderRadius: radius.md, borderWidth: 2, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  thumbLabel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.66)', paddingVertical: 5 },
  thumbText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 3 },
});
