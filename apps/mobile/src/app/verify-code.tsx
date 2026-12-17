import { Redirect, router, useLocalSearchParams } from 'expo-router';

import { parsePhone } from '@/shared/phone';
import { parseSendChannel } from '@/features/auth/logic/send-channel';
import { CodeScreen } from '@/features/auth/screens/code-screen';

export default function VerifyCode() {
  // A parameter repeated in the URL arrives as an array, which both parsers refuse.
  const params = useLocalSearchParams<{
    phone?: string | string[];
    channel?: string | string[];
  }>();
  const phone = parsePhone(params.phone);
  const channel = parseSendChannel(params.channel);
  if (!phone.ok || !channel) {
    return <Redirect href="/sign-in" />;
  }
  return (
    <CodeScreen
      phone={phone.e164}
      channel={channel}
      onChangePhone={() => {
        router.dismissTo('/sign-in');
      }}
    />
  );
}
