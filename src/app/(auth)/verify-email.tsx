import { Redirect } from 'expo-router';
import { signOut } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';
import { auth } from '@/lib/firebase';
import { CodeError, sendSignupCode, verifySignupCode, type CodeTimes } from '@/lib/verification';
import { useAuth } from '@/providers/auth';

const LENGTH = 6;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Sign-up email verification. The user stays here, reads the 6-digit code from their email and types it in.
 * One real TextInput sits over six display boxes: that gives auto-advance, backspace, paste and
 * one-time-code autofill (iOS/Android/web) for free, and a single labelled field for screen readers.
 */
export default function VerifyEmail() {
  const { user, needsVerification, refresh } = useAuth();
  const theme = useTheme();
  const input = useRef<TextInput>(null);
  const [code, setCode] = useState('');
  const [times, setTimes] = useState<CodeTimes | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(true);
  const [focused, setFocused] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const send = useCallback(
    async (onlyIfNone: boolean) => {
      setSending(true);
      setError('');
      setInfo('');
      try {
        const r = await sendSignupCode(onlyIfNone);
        if (r.verified) return refresh();
        if (r.expiresAt && r.resendAt) setTimes({ expiresAt: r.expiresAt, resendAt: r.resendAt });
        if (!onlyIfNone) setInfo('New code sent. Earlier codes no longer work.');
        setCode('');
        input.current?.focus();
      } catch (e) {
        const err = e as CodeError;
        setError(err.message);
        if (err.kind === 'wait' && err.retryAt) setTimes((t) => ({ expiresAt: err.expiresAt ?? t?.expiresAt ?? 0, resendAt: err.retryAt! }));
      } finally {
        setSending(false);
      }
    },
    [refresh],
  );

  // On open (including reopening the app mid-verification) reuse a still-valid code rather than sending another.
  useEffect(() => {
    if (user && needsVerification) void Promise.resolve().then(() => send(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const submit = async (value: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await verifySignupCode(value);
      await refresh(); // needsVerification flips to false → Redirect below
    } catch (e) {
      const err = e as CodeError;
      setError(err.message);
      setCode('');
      if (err.kind === 'expired' || err.kind === 'locked') setTimes((t) => (t ? { ...t, expiresAt: 0 } : t));
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, LENGTH); // paste of "123 456" or "Code: 123456" still works
    setCode(digits);
    if (error) setError('');
    if (digits.length === LENGTH) submit(digits);
  };

  if (!user) return <Redirect href="/sign-in" />;
  if (!needsVerification) return <Redirect href="/" />;

  const expired = !!times && now >= times.expiresAt;
  const canResend = !sending && (!times || now >= times.resendAt);
  const border = (i: number) =>
    error ? '#B4492F' : focused && i === Math.min(code.length, LENGTH - 1) ? '#3354C4' : theme.backgroundSelected;

  return (
    <ThemedView style={styles.fill}>
      <SafeAreaView style={styles.form}>
        <ThemedText type="subtitle" role="heading" aria-level={1}>
          Check your email
        </ThemedText>
        <ThemedText>
          We sent a 6-digit code to <ThemedText style={styles.bold}>{user.email}</ThemedText>. Enter it here to finish
          creating your account. The code is valid for 10 minutes.
        </ThemedText>

        <Pressable onPress={() => input.current?.focus()} accessible={false} style={styles.boxes}>
          {Array.from({ length: LENGTH }, (_, i) => (
            <View
              key={i}
              importantForAccessibility="no-hide-descendants"
              aria-hidden
              style={[styles.box, { borderColor: border(i) }]}>
              <ThemedText style={styles.digit}>{code[i] ?? ''}</ThemedText>
            </View>
          ))}
          <TextInput
            ref={input}
            value={code}
            onChangeText={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoFocus
            editable={!busy}
            maxLength={Platform.OS === 'web' ? undefined : LENGTH}
            keyboardType="number-pad"
            inputMode="numeric"
            textContentType="oneTimeCode"
            autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
            accessibilityLabel="6-digit verification code"
            accessibilityHint="Type or paste the code from your email"
            caretHidden
            style={styles.hiddenInput}
          />
        </Pressable>

        {busy && <ActivityIndicator accessibilityLabel="Checking code" />}
        {!!error && (
          <ThemedText style={styles.error} role="alert">
            {error}
          </ThemedText>
        )}
        {!!info && <ThemedText role="status">{info}</ThemedText>}
        {times && !error && (
          <ThemedText style={styles.muted} role="timer">
            {expired ? 'This code has expired. Send a new one.' : `Code expires in ${clock(times.expiresAt - now)}`}
          </ThemedText>
        )}

        <ThemedText style={styles.muted}>
          No email after a minute? Check your spam or junk folder, then resend.
        </ThemedText>
        <Pressable
          role="button"
          accessibilityState={{ disabled: !canResend }}
          disabled={!canResend}
          onPress={() => send(false)}
          style={[styles.btn, !canResend && { opacity: 0.5 }]}>
          <ThemedText style={styles.btnText}>
            {sending ? 'Sending…' : canResend ? 'Resend code' : `Resend code in ${clock(times!.resendAt - now)}`}
          </ThemedText>
        </Pressable>
        <Pressable role="button" onPress={() => auth && signOut(auth)}>
          <ThemedText type="link">Wrong email? Start again</ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  form: { flex: 1, justifyContent: 'center', gap: 12, padding: 32, maxWidth: 420, width: '100%', alignSelf: 'center' },
  bold: { fontWeight: '600' },
  boxes: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginVertical: 8 },
  box: { width: 44, height: 54, borderWidth: 1.5, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 24, fontWeight: '600' },
  // Covers the boxes so taps, long-press paste and autofill land on the real field; text is invisible.
  hiddenInput: { ...StyleSheet.absoluteFill, color: 'transparent', opacity: 0.02, fontSize: 1 },
  btn: { backgroundColor: '#3354C4', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '600' },
  muted: { opacity: 0.7, fontSize: 14 },
  error: { color: '#B4492F' },
});
