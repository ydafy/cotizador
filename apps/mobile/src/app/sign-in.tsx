import { router } from 'expo-router';

import { PhoneScreen } from '@/features/auth/screens/phone-screen';

export default function SignIn() {
  return (
    <PhoneScreen
      onCodeSent={(phone, channel) => {
        router.push({ pathname: '/verify-code', params: { phone, channel } });
      }}
    />
  );
}
