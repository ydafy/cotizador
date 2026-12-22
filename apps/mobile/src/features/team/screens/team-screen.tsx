import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, RefreshControl, ScrollView } from 'react-native';

import { formatPhone } from '@/shared/phone';
import { createSubmitGuard } from '@/shared/submit-guard';
import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { AppHeader } from '@/shared/ui/app-header';
import { Button } from '@/shared/ui/button';

import { InviteForm } from '../components/invite-form';
import { TeamCard } from '../components/team-card';
import { TeamSkeleton } from '../components/team-skeleton';
import { useTeam } from '../hooks/use-team';
import { openWhatsapp } from '../lib/open-whatsapp';
import type { TeamErrorKey } from '../logic/team-error';
import type { TeamInvitation, TeamMember } from '../logic/team-rows';
import {
  canNotify,
  canRemove,
  canRevoke,
  daysUntilExpiry,
  invitationDisplayStatus,
} from '../logic/team-rules';
import { whatsappUrl } from '../logic/whatsapp-link';

type Notice =
  | { kind: 'error'; error: TeamErrorKey }
  | { kind: 'whatsappFailed' }
  | { kind: 'revoked'; name: string }
  | { kind: 'removed'; name: string };

/**
 * The owner's team (S6, L27): invite a seller, tell them by WhatsApp, list the
 * active members and the invitations, revoke a pending invitation and remove
 * a seller, each after a confirmation. Pull down to read the list again.
 * It is the Equipo tab's first screen, so it has no way back. The lists'
 * shape shows until the first answer (S13).
 */
export function TeamScreen({
  companyId,
  companyName,
  currentUserId,
}: {
  companyId: string;
  companyName: string;
  currentUserId: string;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const team = useTeam(companyId);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [invited, setInvited] = useState<TeamInvitation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // A second tap before React re-renders must not start a second action.
  const [guard] = useState(createSubmitGuard);

  const act = (id: string, action: () => Promise<Notice>) =>
    guard.run(async () => {
      setBusyId(id);
      setNotice(null);
      try {
        setNotice(await action());
      } finally {
        setBusyId(null);
      }
    });

  const notify = (invitation: TeamInvitation) => {
    const url = whatsappUrl(
      invitation.phoneE164,
      t('team.whatsapp.message', {
        name: invitation.displayName,
        company: companyName,
        phone: formatPhone(invitation.phoneE164),
      }),
    );
    void (url ? openWhatsapp(url) : Promise.resolve(false)).then((opened) => {
      if (!opened) {
        setNotice({ kind: 'whatsappFailed' });
      }
    });
  };

  const confirmRevoke = (invitation: TeamInvitation) => {
    Alert.alert(
      t('team.confirmRevoke.title', { name: invitation.displayName }),
      t('team.confirmRevoke.message', {
        phone: formatPhone(invitation.phoneE164),
      }),
      [
        { text: t('team.confirm.cancel'), style: 'cancel' },
        {
          text: t('team.confirmRevoke.confirm'),
          style: 'destructive',
          onPress: () => {
            void act(invitation.id, async () => {
              const result = await team.revoke(invitation.id);
              if (invited?.id === invitation.id) {
                setInvited(null);
              }
              return result.ok
                ? { kind: 'revoked', name: invitation.displayName }
                : { kind: 'error', error: result.error };
            });
          },
        },
      ],
    );
  };

  const confirmRemove = (member: TeamMember) => {
    Alert.alert(
      t('team.confirmRemove.title', { name: member.displayName }),
      t('team.confirmRemove.message'),
      [
        { text: t('team.confirm.cancel'), style: 'cancel' },
        {
          text: t('team.confirmRemove.confirm'),
          style: 'destructive',
          onPress: () => {
            void act(member.id, async () => {
              const result = await team.remove(member.id);
              return result.ok
                ? { kind: 'removed', name: member.displayName }
                : { kind: 'error', error: result.error };
            });
          },
        },
      ],
    );
  };

  const noticeText = (current: Notice): string => {
    switch (current.kind) {
      case 'error':
        return t(`team.errors.${current.error}`);
      case 'whatsappFailed':
        return t('team.whatsapp.failed');
      case 'revoked':
        return t('team.revoked', { name: current.name });
      default:
        return t('team.removed', { name: current.name });
    }
  };

  const { data } = team;
  const refreshControl = (
    <RefreshControl
      refreshing={team.refreshing}
      onRefresh={team.refresh}
      colors={[theme.colors.accent]}
      progressBackgroundColor={theme.colors.surface}
      tintColor={theme.colors.accent}
    />
  );

  return (
    <Box flex={1} backgroundColor="background">
      {/* The header is dark blue in both modes, so the status bar text is always light. */}
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        <Box padding="l" gap="l">
          <Box gap="xs">
            <Text variant="title" accessibilityRole="header">
              {t('team.title')}
            </Text>
            <Text variant="body">{companyName}</Text>
            <Text variant="caption">{t('team.pullToRefresh')}</Text>
          </Box>

          {notice ? (
            <Text
              variant="body"
              color={
                notice.kind === 'error' || notice.kind === 'whatsappFailed'
                  ? 'danger'
                  : 'textPrimary'
              }
              accessibilityLiveRegion="polite"
            >
              {noticeText(notice)}
            </Text>
          ) : null}

          <InviteForm
            onInvite={team.invite}
            onInvited={(invitation) => {
              setNotice(null);
              setInvited(invitation);
            }}
          />

          {invited ? (
            <TeamCard
              title={t('team.invite.sent', { name: invited.displayName })}
              lines={[
                formatPhone(invited.phoneE164),
                t('team.invite.sentHint'),
              ]}
            >
              <Button
                label={t('team.whatsapp.action')}
                onPress={() => {
                  notify(invited);
                }}
              />
            </TeamCard>
          ) : null}

          {data ? (
            <>
              <Box gap="s">
                <Text variant="title" accessibilityRole="header">
                  {t('team.members.title')}
                </Text>
                {data.members.map((member) => (
                  <TeamCard
                    key={member.id}
                    title={
                      member.userId === currentUserId
                        ? t('team.members.you', { name: member.displayName })
                        : member.displayName
                    }
                    lines={[
                      formatPhone(member.phoneE164),
                      t(`roles.${member.role}`),
                    ]}
                  >
                    {canRemove(member, currentUserId) ? (
                      <Button
                        variant="secondary"
                        label={t('team.members.remove')}
                        disabled={busyId !== null}
                        onPress={() => {
                          confirmRemove(member);
                        }}
                      />
                    ) : null}
                  </TeamCard>
                ))}
              </Box>

              <Box gap="s">
                <Text variant="title" accessibilityRole="header">
                  {t('team.invitations.title')}
                </Text>
                {data.invitations.length === 0 ? (
                  <Text variant="body">{t('team.invitations.empty')}</Text>
                ) : null}
                {data.invitations.map((invitation) => {
                  const status = invitationDisplayStatus(
                    invitation,
                    data.loadedAt,
                  );
                  const days = daysUntilExpiry(
                    invitation.expiresAt,
                    data.loadedAt,
                  );
                  const lines = [
                    formatPhone(invitation.phoneE164),
                    t(`roles.${invitation.role}`),
                    t(`team.status.${status}`),
                  ];
                  if (status === 'pending') {
                    lines.push(
                      days > 1
                        ? t('team.invitations.expiresIn', { days })
                        : t('team.invitations.expiresSoon'),
                    );
                  }
                  return (
                    <TeamCard
                      key={invitation.id}
                      title={invitation.displayName}
                      lines={lines}
                    >
                      {canNotify(invitation, data.loadedAt) ? (
                        <Button
                          label={t('team.whatsapp.action')}
                          onPress={() => {
                            notify(invitation);
                          }}
                        />
                      ) : null}
                      {canRevoke(invitation, data.loadedAt) ? (
                        <Button
                          variant="secondary"
                          label={t('team.invitations.revoke')}
                          disabled={busyId !== null}
                          onPress={() => {
                            confirmRevoke(invitation);
                          }}
                        />
                      ) : null}
                    </TeamCard>
                  );
                })}
              </Box>
            </>
          ) : null}

          {team.loadError ? (
            <Box gap="s">
              <Text
                variant="body"
                color="danger"
                accessibilityLiveRegion="polite"
              >
                {t(`team.errors.${team.loadError}`)}
              </Text>
              <Button
                variant="secondary"
                label={t('team.retry')}
                onPress={team.refresh}
              />
            </Box>
          ) : null}
          {!data && !team.loadError ? <TeamSkeleton /> : null}
        </Box>
      </ScrollView>
    </Box>
  );
}
