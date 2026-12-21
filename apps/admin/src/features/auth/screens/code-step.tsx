import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState, type ClipboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { sendCode, verifyCode } from '@cotizador/auth/auth-api';
import { secondsUntilResend } from '@cotizador/auth/otp-code';
import { mayHaveSent, type SendChannel } from '@cotizador/auth/send-channel';
import { createSubmitGuard } from '@cotizador/auth/submit-guard';

import { useSupabase } from '@/shared/supabase/supabase-context';
import { Button } from '@/shared/ui/button';
import { Icon } from '@/shared/ui/icon';
import { LinkButton } from '@/shared/ui/link-button';
import { TextField } from '@/shared/ui/text-field';

import { AuthLead } from '../components/auth-layout';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { maskPhone } from '../logic/phone';
import { codeForm, type CodeFormInput } from '../logic/sign-in-forms';

const CODE_LENGTH = 6;

/**
 * Sign-in, step 2 (states 2 and 3): one field for the 6-digit code, which
 * takes a paste and the browser's one-time-code autofill. It never submits by
 * itself: Enter or **Entrar**. A wrong code leaves what was typed in the field.
 * Another code, by the same channel or by SMS, can be asked for 60 s after the
 * last one, as Auth allows. A verified code signs the user in, and the session
 * provider takes over from there.
 */
export function CodeStep({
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
  const [requestError, setRequestError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One request at a time: Enter, Entrar and the resend links share it.
  const [guard] = useState(createSubmitGuard);
  const {
    register,
    handleSubmit,
    clearErrors,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<CodeFormInput, unknown, { code: string }>({
    resolver: zodResolver(codeForm),
    defaultValues: { code: '' },
    reValidateMode: 'onSubmit',
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const wait = secondsUntilResend(sentAt, now);

  const verify = handleSubmit(({ code }) =>
    guard.run(async () => {
      setRequestError(null);
      setBusy(true);
      const result = await verifyCode(client, phone, code);
      setBusy(false);
      if (!result.ok) {
        reportAuthFailure(result.report);
        setRequestError(t(`auth.errors.${result.error}`));
      }
    }),
  );

  const resend = (next: SendChannel) =>
    guard.run(async () => {
      clearErrors('code');
      setRequestError(null);
      setBusy(true);
      const result = await sendCode(client, phone, next);
      setBusy(false);
      if (result.ok) {
        setChannel(next);
        setSentAt(Date.now());
        setValue('code', '');
        setFocus('code');
        return;
      }
      reportAuthFailure(result.report);
      setRequestError(t(`auth.errors.${result.error}`));
      // The code may be on its way by that channel: show it, and wait before
      // another one, as after a send that worked.
      if (mayHaveSent(result.error)) {
        setChannel(next);
        setSentAt(Date.now());
      }
    });

  // A pasted code may come with spaces or a dash: keep its digits only.
  const pasteDigits = (event: ClipboardEvent<HTMLInputElement>) => {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '');
    if (digits === '') {
      return;
    }
    event.preventDefault();
    setValue('code', digits.slice(0, CODE_LENGTH));
    clearErrors('code');
    setRequestError(null);
  };

  const masked = maskPhone(phone);
  const sentMessage =
    channel === 'whatsapp'
      ? t('auth.code.sentByWhatsapp', { phone: masked })
      : t('auth.code.sentBySms', { phone: masked });
  const [beforePhone = sentMessage, afterPhone = ''] =
    sentMessage.split(masked);
  const error = errors.code ? t('auth.code.invalid') : requestError;

  return (
    <form
      className="sign-in__card"
      aria-labelledby="code-title"
      noValidate
      onSubmit={(event) => {
        void verify(event);
      }}
    >
      <AuthLead titleId="code-title" title={t('auth.code.title')}>
        {beforePhone}
        {sentMessage.includes(masked) ? (
          <span className="num">{masked}</span>
        ) : null}
        {afterPhone}
      </AuthLead>
      <div className="otp-field">
        <TextField
          id="code"
          label={t('auth.code.label')}
          // The design shows the error in place of the hint.
          hint={error ? undefined : t('signIn.code.pasteHint')}
          error={error ?? undefined}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the code is typed right after the number
          autoFocus
          readOnly={busy}
          onPaste={pasteDigits}
          {...register('code', {
            onChange: () => {
              // An error was about the code before this edit.
              clearErrors('code');
              setRequestError(null);
            },
          })}
        />
      </div>
      <Button type="submit" variant="primary" block disabled={busy}>
        {busy ? t('auth.code.checking') : t('auth.code.submit')}
      </Button>
      <div className="sign-in__more">
        {wait > 0 ? (
          <p className="sign-in__caption" aria-live="polite">
            {t('auth.code.resendIn', { seconds: wait })}
          </p>
        ) : null}
        <div className="sign-in__links">
          <LinkButton
            disabled={busy || wait > 0}
            onClick={() => {
              void resend(channel);
            }}
          >
            {t('auth.code.resend')}
          </LinkButton>
          {channel === 'whatsapp' ? (
            <LinkButton
              disabled={busy || wait > 0}
              onClick={() => {
                void resend('sms');
              }}
            >
              {t('auth.code.sendBySms')}
            </LinkButton>
          ) : null}
        </div>
        <LinkButton
          icon={<Icon name="back" />}
          disabled={busy}
          onClick={onChangePhone}
        >
          {t('auth.code.changePhone')}
        </LinkButton>
      </div>
    </form>
  );
}
