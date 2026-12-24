/**
 * For tests only: the words of rendered markup. Nothing in the panel imports
 * it, so it is not in the build. It splits at each `<` instead of removing the
 * tags with one pattern, which can leave a tag behind.
 */

/** The words between the tags, with `gap` in the place of each tag. */
export const textIn = (html: string, gap = ''): string =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join(gap);

/** The text a reader gets, block by block: "|Losa|250 kg|". */
export const textBlocks = (html: string): string =>
  textIn(html, '|').replace(/\|+/g, '|');
