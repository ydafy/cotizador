import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { sendFirstCode } from '@cotizador/auth/auth-api';
import { initialChannel, type SendChannel } from '@cotizador/auth/send-channel';
import { createSubmitGuard } from '@cotizador/auth/submit-guard';

import { useEnv } from '@/shared/env-context';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { TextField } from '@/shared/ui/text-field';

import { AuthLead } from '../components/auth-layout';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { phoneForm, type PhoneFormInput } from '../logic/sign-in-forms';

/**
 * Sign-in, step 1 (state 1): the phone number. The field has focus on open
 * and Enter sends. The code goes by WhatsApp first, as in the app.
 */
export function PhoneStep({
  initialPhone,
  onCodeSent,
}: {
  /** What the user typed before **Cambiar número**. */
  initialPhone: string;
  onCodeSent: (sent: {
    typed: string;
    e164: string;
    channel: SendChannel;
  }) => void;
}) {
  const { t } = useTranslation();
  const client = useSupabase();
  const { appEnv } = useEnv();
  const [sendError, setSendError] = useState<string | null>(null);
  // The button and Enter can fire together: one send at a time.
  const [guard] = useState(createSubmitGuard);
  const {
    register,
    handleSubmit,
    clearErrors,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<PhoneFormInput, unknown, { phone: string }>({
    resolver: zodResolver(phoneForm),
    defaultValues: { phone: initialPhone },
    reValidateMode: 'onSubmit',
  });

  const send = handleSubmit(({ phone }) =>
    guard.run(async () => {
      setSendError(null);
      const result = await sendFirstCode(client, phone, initialChannel(appEnv));
      if (result.ok) {
        reportAuthFailure(result.report);
        onCodeSent({
          typed: getValues('phone'),
          e164: phone,
          channel: result.channel,
        });
        return;
      }
      reportAuthFailure(result.whatsappReport);
      reportAuthFailure(result.report);
      setSendError(t(`auth.errors.${result.error}`));
    }),
  );

  const error = errors.phone ? t('auth.phone.invalid') : sendError;
  return (
    <form
      className="sign-in__card"
      aria-labelledby="phone-title"
      noValidate
      onSubmit={(event) => {
        void send(event);
      }}
    >
      <AuthLead titleId="phone-title" title={t('auth.phone.title')}>
        {t('auth.phone.message')}
      </AuthLead>
      <TextField
        id="phone"
        label={t('auth.phone.label')}
        // The design shows the error in place of the hint.
        hint={error ? undefined : t('auth.phone.hint')}
        error={error ?? undefined}
        prefix={<Icon name="phone" />}
        type="tel"
        autoComplete="tel"
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the design opens with the field focused
        autoFocus
        readOnly={isSubmitting}
        {...register('phone', {
          onChange: () => {
            // An error was about the number before this edit.
            clearErrors('phone');
            setSendError(null);
          },
        })}
      />
      <Button type="submit" variant="primary" block disabled={isSubmitting}>
        {isSubmitting ? t('auth.phone.sending') : t('auth.phone.submit')}
      </Button>
    </form>
  );
}
