import { Redirect, router } from 'expo-router';
import { useMemo } from 'react';

import { useMember } from '@/features/auth/hooks/session-provider';
import { createSupabaseMixDesignCatalog } from '@/features/quote/lib/supabase-mix-design-catalog';
import { NewQuoteScreen } from '@/features/quote/screens/new-quote-screen';
import { useSupabase } from '@/shared/supabase/supabase-context';

export default function NewQuote() {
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
  return (
    <NewQuoteScreen
      catalog={catalog}
      onBack={() => {
        router.dismissTo('/');
      }}
    />
  );
}
