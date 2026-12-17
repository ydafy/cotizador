import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { createSubmitGuard } from '@/shared/submit-guard';
import { Box, Text } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { TextField } from '@/shared/ui/text-field';

import type { TeamFailure } from '../lib/team-api';
import {
  DISPLAY_NAME_MAX,
  inviteFieldError,
  inviteFormSchema,
  type InviteFormInput,
  type InviteFormValues,
} from '../logic/invite-form';
import type { TeamErrorKey } from '../logic/team-error';
import type { TeamInvitation } from '../logic/team-rows';

/**
 * The invite form (L27): React Hook Form with the shared Zod schema (ADR
 * 0008). On success it clears itself and hands the invitation up, so the
 * screen offers to tell the person by WhatsApp.
 */
export function InviteForm({
  onInvite,
  onInvited,
}: {
  onInvite: (
    values: InviteFormValues,
  ) => Promise<{ ok: true; invitation: TeamInvitation } | TeamFailure>;
  onInvited: (invitation: TeamInvitation) => void;
}) {
  const { t } = useTranslation();
  const [submitError, setSubmitError] = useState<TeamErrorKey | null>(null);
  // The button and Enter can fire together: one invite at a time.
  const [guard] = useState(createSubmitGuard);
  const { control, handleSubmit, reset, formState } = useForm<
    InviteFormInput,
    unknown,
    InviteFormValues
  >({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: { displayName: '', phone: '' },
  });

  const send = handleSubmit(async (values) => {
    setSubmitError(null);
    const result = await onInvite(values);
    if (result.ok) {
      reset();
      onInvited(result.invitation);
    } else {
      setSubmitError(result.error);
    }
  });
  const submit = () => guard.run(send);

  const fieldMessage = (message: string | undefined) => {
    const key = inviteFieldError(message);
    return key ? t(`team.invite.errors.${key}`) : null;
  };
  const busy = formState.isSubmitting;

  return (
    <Box gap="m">
      <Text variant="title" accessibilityRole="header">
        {t('team.invite.title')}
      </Text>
      <Controller
        control={control}
        name="displayName"
        render={({ field, fieldState }) => (
          <TextField
            label={t('team.invite.nameLabel')}
            value={field.value}
            onChangeText={(text) => {
              // A refusal was about the values before this edit.
              field.onChange(text);
              setSubmitError(null);
            }}
            onBlur={field.onBlur}
            error={fieldMessage(fieldState.error?.message)}
            autoCapitalize="words"
            autoComplete="name"
            maxLength={DISPLAY_NAME_MAX + 20}
            returnKeyType="next"
            editable={!busy}
          />
        )}
      />
      <Controller
        control={control}
        name="phone"
        render={({ field, fieldState }) => (
          <TextField
            label={t('team.invite.phoneLabel')}
            value={field.value}
            onChangeText={(text) => {
              field.onChange(text);
              setSubmitError(null);
            }}
            onBlur={field.onBlur}
            error={fieldMessage(fieldState.error?.message)}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="send"
            onSubmitEditing={() => {
              void submit();
            }}
            editable={!busy}
          />
        )}
      />
      <Text variant="caption">{t('team.invite.phoneHint')}</Text>
      {submitError ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {t(`team.errors.${submitError}`)}
        </Text>
      ) : null}
      <Button
        label={busy ? t('team.invite.sending') : t('team.invite.submit')}
        disabled={busy}
        onPress={() => {
          void submit();
        }}
      />
    </Box>
  );
}
