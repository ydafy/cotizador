import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEnv } from '@/shared/env-context';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { TextField } from '@/shared/ui/text-field';

import { AuthLayout } from '../components/auth-layout';
import { sendCode } from '../lib/auth-api';
import { parsePhone } from '../logic/phone';
import { initialChannel, type SendChannel } from '../logic/send-channel';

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

  const submit = async () => {
    const phone = parsePhone(value);
    if (!phone.ok) {
      setError(t('auth.phone.invalid'));
      return;
    }
    setError(null);
    setSending(true);
    const channel = initialChannel(appEnv);
    const result = await sendCode(client, phone.e164, channel);
    setSending(false);
    if (result.ok) {
      onCodeSent(phone.e164, channel);
    } else {
      setError(t(`auth.errors.${result.error}`));
    }
  };

  return (
    <AuthLayout title={t('auth.phone.title')} message={t('auth.phone.message')}>
      <TextField
        label={t('auth.phone.label')}
        value={value}
        onChangeText={setValue}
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
        disabled={sending}
        onPress={() => {
          void submit();
        }}
      />
    </AuthLayout>
  );
}
