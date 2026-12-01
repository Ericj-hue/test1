import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/fx/Backdrop';
import { MAX_CONTENT_WIDTH, space, useTheme } from '@/theme';

import { AppText } from './AppText';
import { IconButton } from './Button';

export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

interface ScreenProps {
  title?: string;
  subtitle?: string;
  /** The home screen's brighter, moving background. */
  hero?: boolean;
  /** Hide the back arrow (home screen). */
  hideBack?: boolean;
  onBack?: () => void;
  /** Controls shown at the right of the header. */
  right?: ReactNode;
  /** Scroll the content. Turn off for screens that manage their own layout. */
  scroll?: boolean;
  /** Pinned below the content, above the bottom safe area. */
  footer?: ReactNode;
  children: ReactNode;
}

export function Screen({ title, subtitle, hero, hideBack, onBack, right, scroll = true, footer, children }: ScreenProps) {
  const theme = useTheme();
  const showHeader = !!title || !hideBack || !!right;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <Backdrop hero={hero} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.column}>
          {showHeader ? (
            <View style={styles.header}>
              <View style={styles.headerSide}>
                {hideBack ? null : <IconButton name="back" label="Back" onPress={onBack ?? goBack} testID="back" />}
              </View>
              <View style={styles.headerTitle}>
                {title ? (
                  <AppText variant="heading" numberOfLines={1} center accessibilityRole="header">
                    {title}
                  </AppText>
                ) : null}
                {subtitle ? (
                  <AppText variant="caption" tone="muted" numberOfLines={1} center>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
            </View>
          ) : null}

          {scroll ? (
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : (
            <View style={styles.flex}>{children}</View>
          )}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: space.sm,
  },
  headerSide: { minWidth: 52, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end' },
  headerTitle: { flex: 1, paddingHorizontal: space.xs },
  scrollContent: { padding: space.lg, paddingBottom: space.xxl, gap: space.lg },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
});
