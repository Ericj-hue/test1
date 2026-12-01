import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Ball } from '@/components/game/Ball';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card, Segmented } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { ALL_BALLS } from '@/engine';
import { MAX_NAME_LENGTH } from '@/store';
import { checkDetails, emailLink, logIn, MIN_PASSWORD, signUp } from '@/store/account';
import { radius, space, useTheme } from '@/theme';

import { ConfirmEmail } from './ConfirmEmail';

type Mode = 'login' | 'signup';

/** Remembered because opening the mail app can make the phone reload this one. */
const PENDING_KEY = 'snooker/account-pending-email';

/** Shown instead of the app until someone has logged in. */
export function AuthScreen() {
  const theme = useTheme();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    emailLink === 'confirmed' ? 'Your email is confirmed. You can log in now.' : null,
  );
  const signingUp = mode === 'signup';

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(PENDING_KEY)
      .then((saved) => {
        if (cancelled || !saved) return;
        setEmail((current) => current || saved);
        if (emailLink === 'confirmed') void AsyncStorage.removeItem(PENDING_KEY);
        else setPending(saved);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const waitForEmail = (address: string) => {
    setPending(address);
    setNotice(null);
    void AsyncStorage.setItem(PENDING_KEY, address).catch(() => {});
  };

  const leaveConfirm = (next: Mode) => {
    void AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
    setPending(null);
    setMode(next);
    setPassword('');
    setError(null);
  };

  const submit = async () => {
    if (busy) return;
    const problem = checkDetails(signingUp ? { name, email, password } : { email, password });
    // An existing password is checked by the server, so only its absence matters here.
    if (problem && (signingUp || !password || !/password/.test(problem))) {
      setError(!signingUp && !password ? 'Enter your password.' : problem);
      return;
    }
    setBusy(true);
    setError(null);
    const result = signingUp ? await signUp(name, email, password) : await logIn(email, password);
    // After logging in, this screen is replaced by the app.
    if (result.ok) {
      void AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
      if (signingUp) {
        setMode('login');
        setPassword('');
        setNotice('Your account is created. Log in with your email and password.');
        setBusy(false);
      }
      return;
    }
    setBusy(false);
    if (result.confirm) waitForEmail(email.trim());
    else setError(result.error);
  };

  if (pending) {
    return (
      <ConfirmEmail
        email={pending}
        expired={emailLink === 'expired'}
        onLogIn={() => leaveConfirm('login')}
        onChangeEmail={() => leaveConfirm('signup')}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen hideBack>
        <View style={styles.hero}>
          <View style={styles.balls}>
            {ALL_BALLS.map((ball) => (
              <Ball key={ball} ball={ball} size={30} />
            ))}
          </View>
          <AppText variant="display" center accessibilityRole="header">
            Snooker Scoreboard
          </AppText>
          <AppText tone="dim" center>
            {signingUp ? 'Create your account' : 'Log in to your account'}
          </AppText>
        </View>

        {notice ? (
          <AppText center variant="strong" tone="accent" testID="auth-notice">
            {notice}
          </AppText>
        ) : null}
        {emailLink === 'expired' ? (
          <AppText center style={{ color: theme.danger }} testID="auth-expired">
            That link has expired or was already used. If you have confirmed your email, log in. Otherwise log in to get a new link.
          </AppText>
        ) : null}

        <Segmented
          label="Log in or sign up"
          value={mode}
          onChange={(value: Mode) => {
            setMode(value);
            setError(null);
            setNotice(null);
          }}
          options={[
            { value: 'login', label: 'Log in' },
            { value: 'signup', label: 'Sign up' },
          ]}
        />

        <Card style={styles.card}>
          {signingUp ? (
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              maxLength={MAX_NAME_LENGTH}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
              testID="auth-name"
            />
          ) : null}
          <Field
            ref={emailRef}
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            testID="auth-email"
          />
          <Field
            ref={passwordRef}
            label={signingUp ? `Password (at least ${MIN_PASSWORD} characters)` : 'Password'}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            textContentType={signingUp ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
            testID="auth-password"
          />

          {error ? (
            <AppText style={{ color: theme.danger }} accessibilityLiveRegion="polite" testID="auth-error">
              {error}
            </AppText>
          ) : null}

          <Button
            label={busy ? 'Please wait…' : signingUp ? 'Create account' : 'Log in'}
            variant="primary"
            size="lg"
            disabled={busy}
            onPress={() => void submit()}
            testID="auth-submit"
          />
        </Card>

        <AppText variant="caption" tone="muted" center>
          {signingUp
            ? 'Your matches are private to your account. The owner of this app can see your name and email.'
            : 'Forgotten your password? Ask the person who gave you this app to reset it.'}
        </AppText>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Field({ label, style, ref, ...props }: TextInputProps & { label: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <TextInput
        ref={ref}
        {...props}
        autoCorrect={false}
        accessibilityLabel={label}
        placeholderTextColor={theme.textMuted}
        style={[styles.input, { color: theme.text, borderColor: theme.borderStrong, backgroundColor: theme.surfaceRaised }, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.xl, paddingBottom: space.sm },
  balls: { flexDirection: 'row', gap: 6, marginBottom: space.sm },
  card: { gap: space.lg },
  field: { gap: 6 },
  // 16 px or more, so that iPhones do not zoom in when the box is tapped.
  input: { minHeight: 50, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: 17 },
});
