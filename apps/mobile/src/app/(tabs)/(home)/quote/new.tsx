import { router } from 'expo-router';

import { MemberNewQuote } from '@/features/quote/screens/member-new-quote';

export default function NewQuote() {
  return (
    <MemberNewQuote
      onBack={() => {
        router.dismissTo('/');
      }}
    />
  );
}
