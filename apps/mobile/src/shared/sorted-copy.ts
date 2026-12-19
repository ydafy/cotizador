/**
 * A sorted copy of `items`, leaving `items` as it is. It does what
 * `Array#toSorted` does, which Hermes lacks (see runtime-apis.test.ts).
 */
export const sortedCopy = <T>(
  items: readonly T[],
  compare: (a: T, b: T) => number,
): T[] =>
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh copy; Hermes has no toSorted
  [...items].sort(compare);
