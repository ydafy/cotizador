import { expect, test, type Page } from '@playwright/test';

import {
  COMPANY,
  OWNER,
  SELLER,
  UNINVITED,
  WRONG_CODE,
  type Account,
} from './accounts';

// Sign-in to the admin with the phone code, against the local stack
// (odd/tasks/admin-auth.md, S1, S2 and S6; design/admin-desktop/01-entrar.html).

const phoneField = (page: Page) => page.getByLabel('Número de celular');
const codeField = (page: Page) => page.getByLabel('Código de 6 dígitos');

/** State 1 to state 2: types the number and sends it with Enter. */
const sendCode = async (page: Page, account: Pick<Account, 'typed'>) => {
  await page.goto('/entrar');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Entra con tu celular' }),
  ).toBeVisible();
  await expect(phoneField(page)).toBeFocused();
  await phoneField(page).fill(account.typed);
  await phoneField(page).press('Enter');
};

const expectCodeScreen = async (page: Page, account: Account) => {
  await expect(
    page.getByRole('heading', { level: 1, name: 'Escribe tu código' }),
  ).toBeVisible();
  // The local stack sends by SMS (send-channel.ts).
  await expect(
    page.getByText(`Te lo enviamos por SMS al ${account.masked}.`),
  ).toBeVisible();
  await expect(codeField(page)).toBeFocused();
};

/** Counts the code checks the page sends to Auth. */
const countVerifies = (page: Page) => {
  const verifies: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/auth/v1/verify') {
      verifies.push(request.url());
    }
  });
  return verifies;
};

test('an owner signs in with the code, lands on Inicio with their name, and signs out', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/entrar$/);

  await sendCode(page, OWNER);
  await expectCodeScreen(page, OWNER);
  await codeField(page).fill(OWNER.code);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: `Hola, ${OWNER.name.split(' ')[0]}`,
    }),
  ).toBeVisible();
  const header = page.getByRole('banner');
  await expect(header.getByText(OWNER.name, { exact: true })).toBeVisible();

  // A signed-in owner who opens /entrar goes back to Inicio.
  await page.goto('/entrar');
  await expect(page).toHaveURL(/\/$/);

  await header.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Entra con tu celular' }),
  ).toBeVisible();
  await page.goto('/insumos');
  await expect(page).toHaveURL(/\/entrar$/);
});

test('a seller signs in and sees that the panel is only for the owner', async ({
  page,
}) => {
  await sendCode(page, SELLER);
  await expectCodeScreen(page, SELLER);
  await codeField(page).fill(SELLER.code);
  await codeField(page).press('Enter');

  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Este panel es solo para el dueño, usa la app',
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      `Entraste como vendedor de ${COMPANY}. Tus cotizaciones están en la app de tu celular.`,
    ),
  ).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(0);

  // The panel stays closed to them.
  await page.goto('/insumos');
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Este panel es solo para el dueño, usa la app',
    }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Entra con tu celular' }),
  ).toBeVisible();
});

test('a number with no invitation gets no code', async ({ page }) => {
  await sendCode(page, UNINVITED);

  await expect(page.getByRole('alert')).toHaveText(
    'Necesitas una invitación vigente para entrar. Pídela al dueño de tu empresa.',
  );
  await expect(
    page.getByRole('heading', { level: 1, name: 'Entra con tu celular' }),
  ).toBeVisible();
  await expect(phoneField(page)).toHaveValue(UNINVITED.typed);
  await expect(phoneField(page)).toHaveAttribute('aria-invalid', 'true');
});

test('a wrong code shows the error under the field and keeps the code', async ({
  page,
}) => {
  const verifies = countVerifies(page);
  await sendCode(page, WRONG_CODE);
  await expectCodeScreen(page, WRONG_CODE);

  // The sixth digit does not submit: only Enter or Entrar do.
  const wrong = '123456';
  expect(wrong).not.toBe(WRONG_CODE.code);
  await codeField(page).pressSequentially(wrong);
  await page.waitForTimeout(500);
  expect(verifies).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);

  await codeField(page).press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'El código no es correcto o ya venció. Revísalo o pide otro.',
  );
  expect(verifies).toHaveLength(1);
  await expect(codeField(page)).toHaveValue(wrong);
  await expect(codeField(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Escribe tu código' }),
  ).toBeVisible();
});
