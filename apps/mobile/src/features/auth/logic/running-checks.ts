/**
 * Counts the membership checks in progress. A check may refresh the session
 * itself, and that refresh must not ask for another check: on a phone whose
 * clock is an hour ahead every new token looks expired, so it would never end.
 */
export const runningChecks = () => {
  let count = 0;
  return {
    any: (): boolean => count > 0,
    track: async <T>(check: Promise<T>): Promise<T> => {
      count += 1;
      try {
        return await check;
      } finally {
        count -= 1;
      }
    },
  };
};
