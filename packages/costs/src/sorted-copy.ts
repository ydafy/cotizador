/**
 * A sorted copy of `items`, leaving `items` as it is. It does what
 * `Array#toSorted` does, which Hermes lacks. This package's `lib` is
 * ES2022, so TypeScript rejects `toSorted`.
 */
export const sortedCopy = <T>(
  items: readonly T[],
  compare: (a: T, b: T) => number,
): T[] => [...items].sort(compare);
