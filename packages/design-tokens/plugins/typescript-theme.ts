// Terrazzo plugin that writes tokens.ts: a typed module with hex colors per
// theme and plain px numbers, for the mobile Restyle theme. `@terrazzo/plugin-js`
// emits DTCG color objects, not hex strings, hence this plugin.
//
// transform: for every permutation of the resolver (one per theme), store each
// token as a string (or a record of strings for typography) under FORMAT_ID.
// build: read them back per permutation and print the module.
import type {
  Plugin,
  ResolverInput,
  TokenNormalized,
  TokenTransformed,
} from '@terrazzo/parser';

const FORMAT_ID = 'typescript-theme';
const THEME_MODIFIER = 'theme';

type Stored = string | Record<string, string>;

/** px as is; em only inside typography, where the font size is known. */
function px(
  id: string,
  dimension: { value: number; unit: string },
  fontSize?: number,
): number {
  if (dimension.unit === 'px') return dimension.value;
  if (dimension.unit === 'em' && fontSize !== undefined) {
    return round(dimension.value * fontSize);
  }
  throw new Error(
    `${id}: unsupported unit ${dimension.unit}; use px (em only for letterSpacing).`,
  );
}

function channel(value: number): string {
  return Math.round(value * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

/**
 * The hex comes from the sRGB components, which plugin-css also reads, so web
 * and mobile cannot differ. A stored hex must agree with them.
 */
function colorHex(
  id: string,
  value: {
    colorSpace: string;
    components: readonly (number | null)[];
    alpha?: number;
    hex?: string;
  },
): string {
  if (value.colorSpace !== 'srgb') {
    throw new Error(`${id}: colors must be srgb, got ${value.colorSpace}.`);
  }
  if ((value.alpha ?? 1) !== 1) {
    throw new Error(
      `${id}: alpha ${value.alpha} is not supported; use opaque colors.`,
    );
  }
  const hex = `#${value.components.map((c) => channel(c ?? 0)).join('')}`;
  if (value.hex && value.hex.toUpperCase() !== hex) {
    throw new Error(
      `${id}: hex ${value.hex} disagrees with its components (${hex}).`,
    );
  }
  return hex;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function store(token: TokenNormalized): Stored | undefined {
  switch (token.$type) {
    case 'color':
      return colorHex(token.id, token.$value);
    case 'dimension':
      return String(px(token.id, token.$value));
    case 'fontFamily':
      return JSON.stringify(token.$value);
    case 'typography': {
      const { fontSize, fontWeight, lineHeight, letterSpacing } = token.$value;
      const family = token.partialAliasOf?.fontFamily;
      if (!family?.startsWith('fontFamily.')) {
        throw new Error(`${token.id}: fontFamily must alias {fontFamily.*}.`);
      }
      if (
        typeof fontSize !== 'object' ||
        typeof lineHeight !== 'number' ||
        typeof letterSpacing !== 'object'
      ) {
        throw new Error(
          `${token.id}: needs fontSize, letterSpacing (dimensions) and a unitless lineHeight.`,
        );
      }
      const size = px(token.id, fontSize);
      return {
        fontFamily: JSON.stringify(family.slice('fontFamily.'.length)),
        fontSize: String(size),
        fontWeight: String(fontWeight),
        lineHeight: String(Math.round(size * lineHeight)),
        letterSpacing: String(px(token.id, letterSpacing, size)),
      };
    }
    default:
      throw new Error(`${token.id}: unsupported $type ${token.$type}.`);
  }
}

/** Groups transforms whose id starts with `${group}.` into `{ name: value }`. */
function group(
  transforms: TokenTransformed[],
  name: string,
): Record<string, Stored> {
  const result: Record<string, Stored> = {};
  for (const transform of transforms) {
    if (transform.id.startsWith(`${name}.`)) {
      result[transform.id.slice(name.length + 1)] = transform.value;
    }
  }
  return result;
}

/** Every top-level group except color, in authored order. */
function baseGroups(transforms: TokenTransformed[]): string[] {
  const names = transforms.map((transform) => transform.id.split('.')[0] ?? '');
  return [...new Set(names)].filter((name) => name !== 'color');
}

function printObject(values: Record<string, Stored>, indent: string): string {
  const lines = Object.entries(values).map(([key, value]) => {
    const printed =
      typeof value === 'string' ? value : printObject(value, `${indent}  `);
    return `${indent}  ${key}: ${printed},`;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

function hexes(values: Record<string, Stored>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]),
  );
}

function permutations(
  listPermutations: (() => ResolverInput[]) | undefined,
): ResolverInput[] {
  if (!listPermutations) {
    throw new Error('The resolver is too complex to list its permutations.');
  }
  return listPermutations();
}

export interface TypescriptThemeOptions {
  /** @default "tokens.ts" */
  filename?: string;
  /**
   * Top-level groups left out of the module, such as the desktop layout groups
   * that only the admin reads from tokens.css.
   * @default []
   */
  exclude?: string[];
}

export default function typescriptTheme({
  filename = 'tokens.ts',
  exclude = [],
}: TypescriptThemeOptions = {}): Plugin {
  const excluded = (id: string) => exclude.includes(id.split('.')[0] ?? '');
  return {
    name: 'cotizador:typescript-theme',
    transform({ resolver, setTransform }) {
      for (const input of permutations(resolver.listPermutations)) {
        for (const [id, token] of Object.entries(resolver.apply(input))) {
          if (excluded(id)) continue;
          const value = store(token);
          if (value !== undefined)
            setTransform(id, { format: FORMAT_ID, value, input });
        }
      }
    },
    build({ getTransforms, resolver, outputFile }) {
      const themes: Record<string, Record<string, string>> = {};
      let base: TokenTransformed[] = [];
      for (const input of permutations(resolver.listPermutations)) {
        const theme = input[THEME_MODIFIER];
        if (!theme) throw new Error(`Permutation without a ${THEME_MODIFIER}.`);
        const transforms = getTransforms({ format: FORMAT_ID, input });
        themes[theme] = hexes(group(transforms, 'color'));
        base = transforms;
      }
      const light = themes.light;
      if (!light) throw new Error('The resolver has no light theme.');

      const roles = Object.keys(light)
        .map((role) => JSON.stringify(role))
        .join(' | ');
      const sections = [
        '// Generated by `bun run tokens` from tokens.json. Do not edit.',
        `export const colors = ${printObject(themes, '')} as const;`,
        `export type ColorRole = ${roles};`,
        ...baseGroups(base).map(
          (name) =>
            `export const ${name} = ${printObject(group(base, name), '')} as const;`,
        ),
      ];
      outputFile(filename, `${sections.join('\n\n')}\n`);
    },
  };
}
