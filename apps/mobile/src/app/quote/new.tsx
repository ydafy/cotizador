import { Redirect, router } from 'expo-router';

import { useMember } from '@/features/auth/hooks/session-provider';
import { sampleMixDesignCatalog } from '@/features/quote/lib/sample-mix-design-catalog';
import { NewQuoteScreen } from '@/features/quote/screens/new-quote-screen';

export default function NewQuote() {
  const session = useMember();
  // Every member quotes, owner or seller; signed out, the app starts over.
  if (!session) {
    return <Redirect href="/" />;
  }
  // T4 passes the catalog of the real mix designs (#17) and drops sampleData.
  return (
    <NewQuoteScreen
      catalog={sampleMixDesignCatalog}
      sampleData
      onBack={() => {
        router.dismissTo('/');
      }}
    />
  );
}
