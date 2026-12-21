import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatPhone } from '@/shared/phone';
import { createSubmitGuard } from '@/shared/submit-guard';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { Box, Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { TextField } from '@/shared/ui/text-field';

import { AuthLayout } from '../components/auth-layout';
import { sendCode, verifyCode } from '@cotizador/auth/auth-api';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { parseCode, secondsUntilResend } from '@cotizador/auth/otp-code';
import { mayHaveSent, type SendChannel } from '@cotizador/auth/send-channel';
import {
  createCodeAutoSubmit,
  type VerifyOutcome,
} from '@cotizador/auth/submit-guard';

/**
 * Sign-in, step 2: the 6-digit code. Android fills it from the SMS, iOS offers
 * it from the keyboard. Another code, by the same channel or by SMS, can be
 * asked for 60 s after the last one, as Auth allows. A verified code signs the
 * user in, and the session provider takes over from there.
 */
export function CodeScreen({
  phone,
  channel: firstChannel,
  onChangePhone,
}: {
  phone: string;
  channel: SendChannel;
  onChangePhone: () => void;
}) {
  const { t } = useTranslation();
  const client = useSupabase();
  const [channel, setChannel] = useState(firstChannel);
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One request at a time, and a filled code verifies once even when
  // autofill reports it twice.
  const [guard] = useState(createSubmitGuard);
  const [autoSubmit] = useState(() => createCodeAutoSubmit(guard));

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const wait = secondsUntilResend(sentAt, now);

  // Callers run it through the guard.
  const runVerify = async (code: string): Promise<VerifyOutcome> => {
    setError(null);
    setBusy(true);
    const result = await verifyCode(client, phone, code);
    setBusy(false);
    if (result.ok) {
      return 'done';
    }
    reportAuthFailure(result.report);
    setError(t(`auth.errors.${result.error}`));
    return result.error === 'network' || result.error === 'timeout'
      ? 'retry'
      : 'done';
  };

  const verifyTyped = (input: string) =>
    guard.run(async () => {
      const code = parseCode(input);
      if (code) {
        await runVerify(code);
      } else {
        setError(t('auth.code.invalid'));
      }
    });

  const resend = (next: SendChannel) =>
    guard.run(async () => {
      setError(null);
      setBusy(true);
      const result = await sendCode(client, phone, next);
      setBusy(false);
      if (result.ok) {
        setChannel(next);
        setSentAt(Date.now());
        setValue('');
        autoSubmit.reset();
      } else {
        reportAuthFailure(result.report);
        setError(t(`auth.errors.${result.error}`));
        // The code may be on its way by that channel: show it, and wait before
        // another one, as after a send that worked.
        if (mayHaveSent(result.error)) {
          setChannel(next);
          setSentAt(Date.now());
        }
      }
    });

  const shownPhone = formatPhone(phone);
  return (
    <AuthLayout
      title={t('auth.code.title')}
      message={
        channel === 'whatsapp'
          ? t('auth.code.sentByWhatsapp', { phone: shownPhone })
          : t('auth.code.sentBySms', { phone: shownPhone })
      }
    >
      <TextField
        label={t('auth.code.label')}
        testID="code-input"
        value={value}
        onChangeText={(text) => {
          // An error was about the code before this edit.
          setValue(text);
          setError(null);
          void autoSubmit.onChange(text, runVerify);
        }}
        error={error}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        editable={!busy}
        autoFocus
      />
      <Button
        label={busy ? t('auth.code.checking') : t('auth.code.submit')}
        testID="code-submit"
        disabled={busy}
        onPress={() => {
          void verifyTyped(value);
        }}
      />
      <Box gap="s">
        {wait > 0 ? (
          <Text variant="caption" accessibilityLiveRegion="polite">
            {t('auth.code.resendIn', { seconds: wait })}
          </Text>
        ) : null}
        <Button
          variant="secondary"
          label={t('auth.code.resend')}
          disabled={busy || wait > 0}
          onPress={() => {
            void resend(channel);
          }}
        />
        {channel === 'whatsapp' ? (
          <Button
            variant="secondary"
            label={t('auth.code.sendBySms')}
            disabled={busy || wait > 0}
            onPress={() => {
              void resend('sms');
            }}
          />
        ) : null}
        <Button
          variant="secondary"
          label={t('auth.code.changePhone')}
          disabled={busy}
          onPress={onChangePhone}
        />
      </Box>
    </AuthLayout>
  );
}
