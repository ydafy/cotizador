import { useCallback, useEffect, useRef, useState } from 'react';

import { useSupabase } from '@/shared/supabase/supabase-context';

import { reportTeamFailure } from '../lib/report-team-failure';
import {
  invite as inviteSeller,
  loadTeam,
  removeSeller,
  revokeInvitation,
  type TeamFailure,
} from '../lib/team-api';
import type { InviteFormValues } from '../logic/invite-form';
import type { TeamErrorKey } from '../logic/team-error';
import type { TeamInvitation, TeamMember } from '../logic/team-rows';

export interface TeamData {
  members: TeamMember[];
  invitations: TeamInvitation[];
  /** When the list was read; invitation states are shown as of then. */
  loadedAt: number;
}

/**
 * The owner's team: the list, pull to refresh, and the three actions. Every
 * action reads the list again afterwards, also when the row had already
 * changed, so the screen shows what the database holds.
 */
export function useTeam(companyId: string) {
  const client = useSupabase();
  const [data, setData] = useState<TeamData | null>(null);
  const [loadError, setLoadError] = useState<TeamErrorKey | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Each read gets a number; only the newest one's answer is shown, and none
  // after the screen closed.
  const latestRead = useRef(0);

  const reload = useCallback(() => {
    latestRead.current += 1;
    const read = latestRead.current;
    void loadTeam(client, companyId).then((result) => {
      if (read !== latestRead.current) {
        return;
      }
      if (result.ok) {
        setData({
          members: result.members,
          invitations: result.invitations,
          loadedAt: Date.now(),
        });
        setLoadError(null);
      } else {
        reportTeamFailure(result.report);
        setLoadError(result.error);
      }
      setRefreshing(false);
    });
  }, [client, companyId]);

  useEffect(() => {
    reload();
    return () => {
      latestRead.current += 1;
    };
  }, [reload]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  const afterAction = <T extends { ok: true } | TeamFailure>(result: T): T => {
    if (!result.ok) {
      reportTeamFailure(result.report);
    }
    reload();
    return result;
  };

  const invite = async (values: InviteFormValues) =>
    afterAction(await inviteSeller(client, { companyId, ...values }));
  const revoke = async (invitationId: string) =>
    afterAction(await revokeInvitation(client, invitationId));
  const remove = async (membershipId: string) =>
    afterAction(await removeSeller(client, membershipId));

  return { data, loadError, refreshing, refresh, invite, revoke, remove };
}
