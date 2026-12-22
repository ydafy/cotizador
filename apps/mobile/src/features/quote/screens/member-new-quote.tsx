import { Redirect } from 'expo-router';
import { useMemo } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import { useSupabase } from '@/shared/supabase/supabase-context';

import { createSupabaseMixDesignCatalog } from '../lib/supabase-mix-design-catalog';

import { NewQuoteScreen } from './new-quote-screen';

/**
 * The new quote with the member's company catalog: the route an owner opens
 * from the home, and the root of a seller's Cotizar tab (L7). `onBack` as in
 * `NewQuoteScreen`.
 */
export function MemberNewQuote({ onBack }: { onBack?: () => void }) {
  const session = useMember();
  const client = useSupabase();
  const companyId = session?.member.companyId ?? null;
  // One catalog per company, so the screen reads the mix designs once.
  const catalog = useMemo(
    () =>
      companyId === null
        ? null
        : createSupabaseMixDesignCatalog(client, companyId),
    [client, companyId],
  );
  // Every member quotes, owner or seller; signed out, the app starts over.
  if (!catalog) {
    return <Redirect href="/" />;
  }
  return <NewQuoteScreen catalog={catalog} onBack={onBack} />;
}
