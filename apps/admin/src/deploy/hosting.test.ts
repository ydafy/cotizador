/**
 * The Cloudflare Workers host of the panel (odd/tasks/admin-hosting.md, S2 and
 * S6). Wrangler reads wrangler.jsonc as it does on deploy, and the test reads
 * public/_headers by the rules Cloudflare applies to it: an unindented line is
 * a URL pattern, the indented `Name: value` lines under it are its headers.
 * Vite copies public/ into dist/, so dist/_headers is this file.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { unstable_readConfig } from 'wrangler';

const ADMIN_DIR = join(import.meta.dir, '..', '..');

const config = unstable_readConfig(
  { config: join(ADMIN_DIR, 'wrangler.jsonc') },
  { hideWarnings: true },
);

/** Headers per URL pattern, in the file's order, with lowercase names. */
function parseHeadersFile(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    const separator = line.indexOf(':');
    if (current === undefined || separator === -1) {
      throw new Error(`Not a header line under a URL pattern: ${line}`);
    }
    current.set(
      line.slice(0, separator).trim().toLowerCase(),
      line.slice(separator + 1).trim(),
    );
  }
  return rules;
}

const headers = parseHeadersFile(
  readFileSync(join(ADMIN_DIR, 'public', '_headers'), 'utf8'),
);
const all = headers.get('/*') ?? new Map<string, string>();

/** The CSP of `/*` as directive name to its sources. */
const csp = new Map(
  (all.get('content-security-policy') ?? '')
    .split(';')
    .map((directive) => directive.trim().split(/\s+/))
    .filter(([name]) => name !== undefined && name !== '')
    .map(([name, ...sources]) => [name, sources] as const),
);

describe('wrangler.jsonc', () => {
  test('names the staging Worker and pins a compatibility date', () => {
    expect(config.name).toBe('cotizador-admin-staging');
    expect(config.compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('serves only static assets, with no Worker script', () => {
    expect(config.main).toBeUndefined();
    expect(resolve(ADMIN_DIR, config.assets?.directory ?? '')).toBe(
      join(ADMIN_DIR, 'dist'),
    );
    expect(config.assets?.binding).toBeUndefined();
    expect(config.assets?.run_worker_first).toBeUndefined();
  });

  test('has the previews block that wrangler preview requires, empty because previews need no other settings', () => {
    expect((config as { previews?: unknown }).previews).toEqual({});
  });

  test('answers an unknown path with the app, so client routes load', () => {
    expect(config.assets?.not_found_handling).toBe('single-page-application');
  });

  test('turns on the workers.dev URL and the Preview URLs', () => {
    expect(config.workers_dev).toBe(true);
    expect(config.preview_urls).toBe(true);
  });
});

describe('public/_headers', () => {
  test('has rules only for every path and for /assets/*', () => {
    expect([...headers.keys()]).toEqual(['/*', '/assets/*']);
  });

  test('sends the security headers on every path', () => {
    expect(all.get('x-content-type-options')).toBe('nosniff');
    expect(all.get('x-frame-options')).toBe('DENY');
    expect(all.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(all.get('strict-transport-security')).toBe('max-age=31536000');
    expect(all.get('permissions-policy')).toBe(
      'camera=(), microphone=(), geolocation=(), payment=()',
    );
  });

  test('allows scripts, styles, fonts and images only from the panel', () => {
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('script-src')).toEqual(["'self'"]);
    expect(csp.get('style-src')).toEqual(["'self'"]);
    // Vite inlines font files under 4 KiB into the stylesheet as data: URLs.
    expect(csp.get('font-src')).toEqual(["'self'", 'data:']);
    expect(csp.get('img-src')).toEqual(["'self'", 'data:']);
    const sources = [...csp.values()].flat();
    expect(sources).not.toContain("'unsafe-inline'");
    expect(sources).not.toContain("'unsafe-eval'");
  });

  test('connects only to the panel, Supabase and Sentry ingest', () => {
    expect(csp.get('connect-src')).toEqual([
      "'self'",
      'https://*.supabase.co',
      'wss://*.supabase.co',
      'https://*.ingest.sentry.io',
      'https://*.ingest.us.sentry.io',
    ]);
  });

  test('refuses framing, plugins, other base URLs and other form targets', () => {
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'self'"]);
    expect(csp.get('form-action')).toEqual(["'self'"]);
  });

  test('caches only the hashed files under /assets/ for a year, immutable', () => {
    expect(headers.get('/assets/*')).toEqual(
      new Map([['cache-control', 'public, max-age=31536000, immutable']]),
    );
    expect(all.has('cache-control')).toBe(false);
  });
});
