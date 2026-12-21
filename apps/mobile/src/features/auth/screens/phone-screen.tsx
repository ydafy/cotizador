import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEnv } from '@/shared/env-context';
import { parsePhone } from '@/shared/phone';
import { createSubmitGuard } from '@/shared/submit-guard';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { TextField } from '@/shared/ui/text-field';

import { AuthLayout } from '../components/auth-layout';
import { sendFirstCode } from '@cotizador/auth/auth-api';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { initialChannel, type SendChannel } from '@cotizador/auth/send-channel';

/** Sign-in, step 1: the phone number. The code goes by WhatsApp first (S2). */
export function PhoneScreen({
  onCodeSent,
}: {
  onCodeSent: (phone: string, channel: SendChannel) => void;
}) {
  const { t } = useTranslation();
  const client = useSupabase();
  const { appEnv } = useEnv();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The button and Enter can fire together: one send at a time.
  const [guard] = useState(createSubmitGuard);

  const send = async () => {
    const phone = parsePhone(value);
    if (!phone.ok) {
      setError(t('auth.phone.invalid'));
      return;
    }
    setError(null);
    setSending(true);
    const result = await sendFirstCode(
      client,
      phone.e164,
      initialChannel(appEnv),
    );
    setSending(false);
    if (result.ok) {
      reportAuthFailure(result.report);
      onCodeSent(phone.e164, result.channel);
    } else {
      reportAuthFailure(result.whatsappReport);
      reportAuthFailure(result.report);
      setError(t(`auth.errors.${result.error}`));
    }
  };
  const submit = () => guard.run(send);

  return (
    <AuthLayout title={t('auth.phone.title')} message={t('auth.phone.message')}>
      <TextField
        label={t('auth.phone.label')}
        testID="phone-input"
        value={value}
        onChangeText={(text) => {
          // An error was about the number before this edit.
          setValue(text);
          setError(null);
        }}
        error={error}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="send"
        onSubmitEditing={() => {
          void submit();
        }}
        editable={!sending}
        autoFocus
      />
      <Text variant="caption">{t('auth.phone.hint')}</Text>
      <Button
        label={sending ? t('auth.phone.sending') : t('auth.phone.submit')}
        testID="phone-submit"
        disabled={sending}
        onPress={() => {
          void submit();
        }}
      />
    </AuthLayout>
  );
}
