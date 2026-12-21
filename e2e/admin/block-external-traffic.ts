import type { Page } from '@playwright/test';

/** Lets only GET requests to the page's own origin through and records the rest. */
export const blockExternalTraffic = async (page: Page, origin: string) => {
  const blocked: string[] = [];
  await page.route('**/*', (route) => {
    const request = route.request();
    if (
      new URL(request.url()).origin === origin &&
      request.method() === 'GET'
    ) {
      return route.continue();
    }
    blocked.push(`${request.method()} ${request.url()}`);
    return route.abort('blockedbyclient');
  });
  return blocked;
};
