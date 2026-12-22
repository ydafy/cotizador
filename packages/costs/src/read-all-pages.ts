/**
 * PostgREST answers at most `max_rows` rows for one select (1000 in
 * supabase/config.jsonc and on hosted projects) and cuts the rest with no
 * error, so a company-wide read asks page by page until a page comes back
 * short. The query must order by a unique column last, so pages neither
 * repeat nor skip a row.
 */
export const PAGE_SIZE = 1000;

interface PageResponse {
  data: unknown;
  error: unknown;
  status: number;
}

/**
 * Every row of a select, as one response: `page` builds the select for the
 * rows `from` to `to`, both included (`.range(from, to)`). The first page
 * that fails, or that is not a list, is returned as it came.
 */
export const readAllPages = async (
  page: (from: number, to: number) => PromiseLike<PageResponse>,
): Promise<PageResponse> => {
  const all: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    // Each page starts where the previous one ended, so they run in order.
    // oxlint-disable-next-line no-await-in-loop -- pages depend on the previous one's length
    const response = await page(from, from + PAGE_SIZE - 1);
    if (response.error || !Array.isArray(response.data)) {
      return response;
    }
    all.push(...response.data);
    if (response.data.length < PAGE_SIZE) {
      return { ...response, data: all };
    }
  }
};
