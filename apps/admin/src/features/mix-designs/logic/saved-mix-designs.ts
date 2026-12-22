import type {
  MixDesign,
  MixDesignLine,
} from '@cotizador/costs/mix-design-rows';

/** What this page saved since its last read, by id. An archive leaves the lines as they were. */
export type SavedMixDesigns = ReadonlyMap<
  string,
  { mix: MixDesign; lines?: readonly MixDesignLine[] | undefined }
>;

/**
 * The rows of the last read with what this page saved after it, so a save
 * shows at once, also when the read that follows it fails.
 */
export const withSavedMixDesigns = <
  Rows extends { mixes: MixDesign[]; lines: MixDesignLine[] },
>(
  rows: Rows,
  saved: SavedMixDesigns,
): Rows => {
  const known = new Set(rows.mixes.map(({ id }) => id));
  const entries = [...saved.values()];
  return {
    ...rows,
    mixes: [
      ...rows.mixes.map((mix) => saved.get(mix.id)?.mix ?? mix),
      ...entries.map(({ mix }) => mix).filter(({ id }) => !known.has(id)),
    ],
    lines: [
      ...rows.lines.filter((line) => !saved.get(line.mixDesignId)?.lines),
      ...entries.flatMap(({ lines }) => lines ?? []),
    ],
  };
};
