import type { Page } from '@playwright/test';

import { blockExternalTraffic } from './block-external-traffic';
import { fakeMaterialsServer } from './fake-materials-server';
import {
  fakeMixDesignId,
  fakeMixDesignsServer,
  type FakeMixDesign,
} from './fake-mix-designs-server';
import { fakeOwnerSession, type FakeMaterial } from './fake-owner-session';

/*
 * The company and the locators of the specs of Mezclas, with the browser's
 * clock at the day of the drawings.
 */
export const NOW = new Date('2026-12-22T09:32:00-06:00');

// Invented names, prices and quantities, after the artboard's: not partner
// data and not a recommendation.
export const priced = (
  name: string,
  kind: FakeMaterial['kind'],
  validFrom = '2026-12-01',
): FakeMaterial => ({
  name,
  kind,
  prices: [{ validFrom, cents: 10000, unit: 'kg' }],
});
export const CEMENT = 'Cemento CPC 30R';
export const SAND = 'Arena de río';
export const GRAVEL = 'Grava 3/4"';
export const WATER = 'Agua';
export const REDUCER = 'Aditivo reductor de agua';
export const RETARDER = 'Retardante de fraguado';
export const MATERIALS: readonly FakeMaterial[] = [
  priced(CEMENT, 'cement'),
  priced(SAND, 'aggregate'),
  priced(GRAVEL, 'aggregate'),
  { ...priced(WATER, 'water'), mixesIn: 'l' },
  { name: REDUCER, kind: 'admixture', mixesIn: 'l', prices: [] },
  { ...priced(RETARDER, 'admixture'), mixesIn: 'l' },
];
export const BASE = {
  [CEMENT]: '300',
  [SAND]: '800',
  [GRAVEL]: '900',
  [WATER]: '190',
};
export const PUMPED = {
  [RETARDER]: '0.6',
  [WATER]: '198',
  [CEMENT]: '345',
  [REDUCER]: '1.7',
  [GRAVEL]: '905',
  [SAND]: '815',
};
export const mix = (
  name: string,
  strength: string,
  slump: string,
  size = '19',
  changes: Partial<FakeMixDesign> = {},
): FakeMixDesign => ({ name, strength, slump, size, lines: BASE, ...changes });
export const OPEN = 'Losa 250 bombeable';
export const LAST = 'Muro 350';
export const OLD = 'Losa 250 invierno 2025';
export const MIXES: readonly FakeMixDesign[] = [
  mix('Banqueta 150', '150', '12', '9.5'),
  mix('Columna 300', '300', '12'),
  mix('Firme 150', '150', '10'),
  mix('Losa 200', '200', '12'),
  mix('Losa 200 bombeable', '200', '14', '19', { lines: PUMPED }),
  mix('Losa 200 con arena triturada', '200', '12', '19', { archived: true }),
  mix('Losa 250', '250', '12'),
  mix(OPEN, '250', '14', '19', { lines: PUMPED }),
  mix(OLD, '250', '12', '19', { archived: true, lines: PUMPED }),
  mix(LAST, '350', '14'),
  mix('Piso industrial 350 con fibra', '350', '10'),
  mix('Plantilla 100', '100', '10'),
  mix('Trabe 300 bombeable', '300', '16', '9.5', { lines: PUMPED }),
  mix('Zapata 250', '250', '10', '38'),
];
export const IN_ORDER = [
  'Plantilla 100',
  'Firme 150',
  'Banqueta 150',
  'Losa 200',
  'Losa 200 bombeable',
  'Zapata 250',
  'Losa 250',
  OPEN,
  'Columna 300',
  'Trabe 300 bombeable',
  'Piso industrial 350 con fibra',
  LAST,
];
export const idOf = (name: string) =>
  fakeMixDesignId(MIXES.findIndex((row) => row.name === name));
export const NO_CONNECTION =
  'No hay conexión. Revisa tu internet e intenta de nuevo.';

export const open = async (
  page: Page,
  baseURL: string | undefined,
  {
    path = '/mezclas',
    width = 1280,
    height = 940,
    mixes = MIXES,
    materials = MATERIALS,
    ready,
  }: {
    path?: string;
    width?: number;
    height?: number;
    mixes?: readonly FakeMixDesign[];
    materials?: readonly FakeMaterial[];
    /** Runs before the page opens. */
    ready?: (server: Servers) => void;
  } = {},
) => {
  await page.setViewportSize({ width, height });
  const blocked = await blockExternalTraffic(page, baseURL ?? '');
  await page.clock.setFixedTime(NOW);
  await fakeOwnerSession(page, NOW);
  const servers: Servers = {
    materials: await fakeMaterialsServer(page, materials),
    mixes: await fakeMixDesignsServer(page, mixes, materials),
    blocked,
  };
  ready?.(servers);
  await page.goto(path);
  return servers;
};
export interface Servers {
  materials: Awaited<ReturnType<typeof fakeMaterialsServer>>;
  mixes: Awaited<ReturnType<typeof fakeMixDesignsServer>>;
  blocked: string[];
}

export const title = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });
export const rowLinks = (page: Page) =>
  page.getByRole('table').getByRole('rowheader').getByRole('link');
export const rowLink = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true });
export const row = (page: Page, name: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) });
/** A row of the list, by its link: its header also says what has no price. */
export const listRow = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: rowLink(page, name) });
/** The block of an f'c, once per group. */
export const strengthBlock = (page: Page, strength: string) =>
  page.getByRole('rowheader', { name: `${strength} kg/cm²`, exact: true });
export const chip = (page: Page, name: string) =>
  page.getByRole('radio', { name, exact: true });
export const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
export const back = (page: Page) =>
  page.getByRole('main').getByRole('link', { name: 'Mezclas', exact: true });
export const question = (page: Page) => page.getByRole('alertdialog');
export const panel = (page: Page) =>
  page.getByRole('dialog', { name: 'Nuevo precio' });
export const status = (page: Page) =>
  page.getByRole('main').getByRole('status');
export const detailUrl = (name: string) =>
  new RegExp(`/mezclas/${idOf(name)}$`);
export const scrollTop = (page: Page) =>
  page.locator('main').evaluate((main) => main.scrollTop);

/** The owner comes back to the browser tab. */
export const showTab = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

export const confirm = async (page: Page, action: 'Archivar' | 'Restaurar') => {
  await button(page, action).click();
  await question(page)
    .getByRole('button', { name: `${action} mezcla`, exact: true })
    .click();
};
