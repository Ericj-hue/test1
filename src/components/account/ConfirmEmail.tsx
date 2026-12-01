import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { resendConfirmation } from '@/store/account';
import { space, useTheme } from '@/theme';

/** Supabase refuses to send a second email sooner than this. */
const RESEND_SECONDS = 60;

interface ConfirmEmailProps {
  email: string;
  /** The link that was opened no longer works. */
  expired: boolean;
  onLogIn: () => void;
  onChangeEmail: () => void;
}

/** The page after signing up: confirm in the mail app, then come back and log in. */
export function ConfirmEmail({ email, expired, onLogIn, onChangeEmail }: ConfirmEmailProps) {
  const theme = useTheme();
  const toast = useToast();
  const [wait, setWait] = useState(expired ? 0 : RESEND_SECONDS);

  useEffect(() => {
    if (wait === 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const resend = async () => {
    setWait(RESEND_SECONDS);
    const result = await resendConfirmation(email);
    toast.show(result.ok ? { message: `Sent again to ${email}` } : { message: result.error, tone: 'warning' });
  };

  const openMail = () => {
    const gmail = /@(gmail|googlemail)\.com$/i.test(email);
    void Linking.openURL(gmail ? 'https://mail.google.com/' : 'mailto:').catch(() => {});
  };

  return (
    <Screen hideBack>
      <View style={styles.hero}>
        <AppText variant="display" center accessibilityRole="header">
          Check your email
        </AppText>
        <AppText tone="dim" center>
          We sent a confirmation link to
        </AppText>
        <AppText variant="heading" center testID="confirm-email">
          {email}
        </AppText>
        {expired ? (
          <AppText center style={{ color: theme.danger }}>
            That link has expired or was already used. If you have already confirmed, log in. Otherwise send a new link.
          </AppText>
        ) : null}
      </View>

      <Card style={styles.card}>
        <AppText>1. Open the email from us. Look in spam if you cannot see it.</AppText>
        <AppText>2. Tap the link to confirm your address.</AppText>
        <AppText>3. Come back here and log in.</AppText>
        <Button
          label={/@(gmail|googlemail)\.com$/i.test(email) ? 'Open Gmail' : 'Open mail app'}
          onPress={openMail}
          testID="confirm-open-mail"
        />
        <Button label="I have confirmed, log in" variant="primary" size="lg" onPress={onLogIn} testID="confirm-login" />
      </Card>

      <Button
        label={wait > 0 ? `Send again in ${wait} s` : 'Send the email again'}
        disabled={wait > 0}
        onPress={() => void resend()}
        testID="confirm-resend"
      />
      <Button label="Use a different email" variant="ghost" onPress={onChangeEmail} testID="confirm-change" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.xl, paddingBottom: space.sm },
  card: { gap: space.md },
});
