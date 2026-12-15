// Guard for docs/README.md, docs/glossary.md and the container diagram. The
// index must link every doc under docs/, so a new doc cannot hide from agents
// and readers. The glossary must keep a row for each term of issue #46, and a
// row marked `in code` must name identifiers that exist. The diagram must name
// every app under apps/. Checked by docs-index.test.ts.
import { posix } from 'node:path';

const INDEX = 'docs/README.md';
const GLOSSARY = 'docs/glossary.md';
const DIAGRAM = 'docs/architecture/c4-containers.md';

// A new app is a new container: the diagram has to show it.
export function findMissingContainers(input: {
  diagram: string;
  files: string[];
}): string[] {
  const apps = new Set<string>();
  for (const file of input.files) {
    const [top, name] = file.split('/');
    if (top === 'apps' && name) apps.add(`apps/${name}`);
  }
  return [...apps]
    .toSorted()
    .filter(
      (app) => !new RegExp(`(?<![\\w-])${app}(?![\\w-])`).test(input.diagram),
    )
    .map((app) => `${DIAGRAM}: does not name ${app}`);
}

// The domain terms agents confuse, named in issue #46.
export const REQUIRED_TERMS = [
  'olla',
  'm³',
  "f'c",
  'diseño de mezcla',
  'bombeo',
  'tarifa publicada',
  'piso de margen',
  'autorización',
  'vacío de olla',
];

// Single ADRs are listed by docs/adr/README.md, so the index links only that.
export function isIndexedDoc(path: string): boolean {
  if (!/^docs\/.+\.md$/.test(path) || path === INDEX) return false;
  return !path.startsWith('docs/adr/') || path === 'docs/adr/README.md';
}

export function isCodeSource(path: string): boolean {
  return /^(apps|packages|supabase)\/.+\.(ts|tsx|sql|jsonc?)$/.test(path);
}

export function findUnlistedDocs(input: {
  index: string;
  docs: string[];
}): string[] {
  const linked = new Set<string>();
  for (const [, target = ''] of input.index.matchAll(/\]\(([^)\s]+)\)/g)) {
    linked.add(posix.join('docs', target.split('#')[0] ?? ''));
  }
  return input.docs
    .filter((doc) => !linked.has(doc))
    .map((doc) => `${INDEX}: does not link ${doc}`);
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

type GlossaryRow = { term: string; codeName: string; status: string };

// Rows of every table whose header starts with "Término".
function readGlossaryRows(markdown: string): GlossaryRow[] {
  const rows: GlossaryRow[] = [];
  let header: string[] | undefined;
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      header = undefined;
      continue;
    }
    const row = cells(line);
    if (header === undefined) {
      header = row;
      continue;
    }
    if (header[0] !== 'Término' || /^:?-+:?$/.test(row[0] ?? '')) continue;
    rows.push({
      term: row[0] ?? '',
      codeName: row[header.indexOf('Code name')] ?? '',
      status: row[header.indexOf('Status')] ?? '',
    });
  }
  return rows;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findGlossaryProblems(input: {
  glossary: string;
  sources: string[];
}): string[] {
  const rows = readGlossaryRows(input.glossary);
  const problems: string[] = [];
  const terms = new Set(rows.map((row) => row.term));
  for (const term of REQUIRED_TERMS) {
    if (!terms.has(term)) problems.push(`${GLOSSARY}: no row for "${term}"`);
  }
  for (const row of rows) {
    if (row.status !== 'proposed' && row.status !== 'in code') {
      problems.push(
        `${GLOSSARY}: "${row.term}" has status "${row.status}", expected "proposed" or "in code"`,
      );
      continue;
    }
    const identifiers = [...row.codeName.matchAll(/`([^`]+)`/g)].map(
      ([, name = '']) => name,
    );
    if (identifiers.length === 0) {
      problems.push(`${GLOSSARY}: "${row.term}" has no code name in code font`);
      continue;
    }
    if (row.status !== 'in code') continue;
    for (const identifier of identifiers) {
      const word = new RegExp(`(?<!\\w)${escape(identifier)}(?!\\w)`);
      if (!input.sources.some((source) => word.test(source))) {
        problems.push(
          `${GLOSSARY}: "${row.term}" is in code but \`${identifier}\` is not in apps/, packages/, or supabase/`,
        );
      }
    }
  }
  return problems;
}
