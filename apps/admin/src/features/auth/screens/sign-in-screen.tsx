import { useState } from 'react';

import type { SendChannel } from '@cotizador/auth/send-channel';

import { AuthLayout } from '../components/auth-layout';
import { useSession } from '../hooks/session-provider';
import { ownerGate } from '../logic/owner-gate';
import { CodeStep } from './code-step';
import {
  CheckFailedScreen,
  NoAccessScreen,
  SellerGateScreen,
  SessionLoadingScreen,
} from './gate-screens';
import { PhoneStep } from './phone-step';

/**
 * `/entrar`: the six states of design/admin-desktop/01-entrar.html. Signed
 * out, the phone and then the code; signed in, who does not get the panel and
 * why. An owner never stays here: the router sends them to Inicio.
 */
export function SignInScreen() {
  const { state } = useSession();
  const gate = ownerGate(state);
  return (
    <AuthLayout>
      {(() => {
        switch (gate) {
          case 'sign-in':
            return <SignInSteps />;
          case 'seller':
            return state.status === 'member' ? (
              <SellerGateScreen companyName={state.member.companyName} />
            ) : null;
          case 'no-access':
            return <NoAccessScreen />;
          case 'check-failed':
            return <CheckFailedScreen />;
          case 'wait':
          case 'owner':
            return <SessionLoadingScreen />;
          default: {
            const unhandled: never = gate;
            return unhandled;
          }
        }
      })()}
    </AuthLayout>
  );
}

type Step =
  | { step: 'phone'; typed: string }
  | { step: 'code'; typed: string; e164: string; channel: SendChannel };

/** The phone, then the code; **Cambiar número** goes back with the number kept. */
function SignInSteps() {
  const [step, setStep] = useState<Step>({ step: 'phone', typed: '' });
  if (step.step === 'phone') {
    return (
      <PhoneStep
        initialPhone={step.typed}
        onCodeSent={(sent) => {
          setStep({ step: 'code', ...sent });
        }}
      />
    );
  }
  return (
    <CodeStep
      phone={step.e164}
      channel={step.channel}
      onChangePhone={() => {
        setStep({ step: 'phone', typed: step.typed });
      }}
    />
  );
}
