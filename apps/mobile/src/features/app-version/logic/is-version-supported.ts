// MAJOR[.MINOR[.PATCH]], digits only. Store versions carry no pre-release tag.
const VERSION = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/;

const parse = (version: string): [number, number, number] => {
  const match = VERSION.exec(version.trim());
  if (!match) {
    throw new RangeError(`Not a version: "${version}"`);
  }
  return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)];
};

/**
 * Whether the installed version is at or above the minimum supported one.
 * A missing minor or patch counts as zero. Throws a RangeError on a value that
 * is not a version, so a typo on the server never passes as a comparison.
 */
export const isVersionSupported = (
  current: string,
  minimum: string,
): boolean => {
  const installed = parse(current);
  const required = parse(minimum);
  for (let part = 0; part < 3; part += 1) {
    const difference = (installed[part] ?? 0) - (required[part] ?? 0);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return true;
};
