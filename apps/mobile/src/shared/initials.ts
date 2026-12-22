/**
 * A member's initials for the profile card and the header button (S2): the
 * first letter of the first two words, usually a given name and the first
 * surname ("Javier Ramírez López" is "JR"), or one letter for a one-word name.
 * Accents stay; a decomposed accent is composed first, so it is not split
 * from its letter. A blank name has none.
 */
export const initials = (name: string): string =>
  name
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toLocaleUpperCase('es-MX');
