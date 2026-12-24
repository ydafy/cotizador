import { describe, expect, test } from 'bun:test';
// oxlint-disable-next-line import/no-unassigned-import -- initializes i18next
import '@/shared/i18n/i18n';

import type { SessionState } from '@cotizador/auth/session-state';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

import type { Env } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { createAdminClient } from '@/shared/supabase/create-admin-client';
import { SupabaseProvider } from '@/shared/supabase/supabase-context';

import { SessionContext } from '../hooks/session-provider';
import { CodeStep } from './code-step';
import { SignInScreen } from './sign-in-screen';

const TEST_ENV: Env = {
  appEnv: 'local',
  supabaseUrl: 'https://supabase-test.invalid',
  supabasePublishableKey: 'test-placeholder-not-a-credential',
  sentryDsn: undefined,
};

const member = (role: 'owner' | 'seller'): SessionState => ({
  status: 'member',
  member: {
    id: '00000000-0000-4000-8000-000000000001',
    companyId: '00000000-0000-4000-8000-000000000002',
    userId: '00000000-0000-4000-8000-000000000003',
    role,
    displayName: 'Ana Pérez',
    companyName: 'Concretos del Bajío',
  },
});

const render = (
  node: ReactNode,
  state: SessionState = { status: 'signed-out' },
  signOutFailed = false,
) =>
  renderToString(
    <EnvProvider env={TEST_ENV}>
      <SupabaseProvider client={createAdminClient(TEST_ENV)}>
        <SessionContext.Provider
          value={{
            state,
            signOut: () => undefined,
            retry: () => undefined,
            signOutFailed,
          }}
        >
          {node}
        </SessionContext.Provider>
      </SupabaseProvider>
    </EnvProvider>,
  );

/** The words between the tags. */
const text = (html: string) =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join('');

describe('/entrar, signed out', () => {
  test('state 1: the phone field with focus, its hint and Enviar código', () => {
    const html = render(<SignInScreen />);
    expect(html).toContain('El panel del dueño: tus insumos');
    expect(html).toContain('Lo que cambies aquí se ve también en la app.');
    expect(html).toContain('>Entra con tu celular</h1>');
    expect(html).toMatch(
      /<input[^>]*type="tel"[^>]*autoComplete="tel"[^>]*autofocus|<input[^>]*autofocus[^>]*type="tel"/i,
    );
    expect(html).toContain('Escribe tus 10 dígitos.');
    expect(html).toMatch(
      /<button[^>]*type="submit"[^>]*>Enviar código<\/button>/,
    );
  });
});

describe('the code step', () => {
  test('state 2: one code input for paste and autofill, the masked number and the wait', () => {
    const html = render(
      <CodeStep
        phone="+525512344821"
        channel="whatsapp"
        onChangePhone={() => undefined}
      />,
    );
    const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => tag);
    expect(inputs).toHaveLength(1);
    const [input = ''] = inputs;
    for (const attribute of [
      'type="text"',
      'inputMode="numeric"',
      'autoComplete="one-time-code"',
      'maxLength="6"',
    ]) {
      expect(input).toContain(attribute);
    }
    expect(text(html)).toContain(
      'Te lo enviamos por WhatsApp al +52 55 •••• 4821.',
    );
    expect(html).toContain('<span class="num">+52 55 •••• 4821</span>');
    expect(text(html)).toContain('Puedes pegarlo completo.');
    expect(text(html)).toContain('Puedes pedir otro código en 60 s.');
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Reenviar código<\/button>/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Enviar por SMS<\/button>/);
    expect(text(html)).toContain('Cambiar número');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Entrar<\/button>/);
  });

  test('a code sent by SMS offers no SMS link', () => {
    const html = render(
      <CodeStep
        phone="+525500000001"
        channel="sms"
        onChangePhone={() => undefined}
      />,
    );
    expect(text(html)).toContain('Te lo enviamos por SMS al +52 55 •••• 0001.');
    expect(html).not.toContain('Enviar por SMS');
  });
});

describe('/entrar, signed in without the panel', () => {
  test('state 4: a seller is sent to the app, with sign-out only', () => {
    const html = render(<SignInScreen />, member('seller'));
    expect(html).toContain(
      '>Este panel es solo para el dueño, usa la app</h1>',
    );
    expect(text(html)).toContain(
      'Entraste como vendedor de Concretos del Bajío. Tus cotizaciones están en la app de tu celular.',
    );
    expect([...html.matchAll(/<button\b/g)]).toHaveLength(1);
    expect(text(html)).toContain('Cerrar sesión');
  });

  test('state 5: a user with no company, with sign-out', () => {
    const html = render(<SignInScreen />, { status: 'no-membership' });
    expect(html).toContain('>Tu cuenta no tiene acceso a ninguna empresa</h1>');
    expect(text(html)).toContain(
      'Si trabajas en una empresa que usa Cotizador, pídele a su dueño que te invite.',
    );
    expect(text(html)).toContain('Cerrar sesión');
  });

  test('state 5, the failed check: why, with Reintentar and sign-out', () => {
    const html = render(<SignInScreen />, {
      status: 'failed',
      error: 'network',
    });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain('No pudimos revisar tu acceso');
    expect(text(html)).toContain(
      'No hay conexión. Revisa tu internet e intenta de nuevo.',
    );
    expect(text(html)).toContain('Reintentar');
    expect(text(html)).toContain('Cerrar sesión');
  });

  test('a failed sign-out says the session is still open', () => {
    const html = render(<SignInScreen />, { status: 'no-membership' }, true);
    expect(text(html)).toContain('No se cerró tu sesión');
  });

  test('while the session is checked, and for an owner on the way to Inicio, it shows loading', () => {
    for (const state of [{ status: 'checking' } as const, member('owner')]) {
      const html = render(<SignInScreen />, state);
      expect(html).toContain('<output class="sign-in__caption">');
      expect(text(html)).toContain('Cargando');
      expect(html).not.toContain('<form');
    }
  });
});
