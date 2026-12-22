import { useFocusEffect } from 'expo-router';
import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/** What a new form just saved (S9): a material or a mix design. */
export interface JustSaved {
  kind: 'material' | 'mixDesign';
  id: string;
  name: string;
}

interface JustSavedValue {
  saved: JustSaved | null;
  announce: (saved: JustSaved) => void;
  clear: () => void;
}

const JustSavedContext = createContext<JustSavedValue | null>(null);

/**
 * Holds what a new form just saved, so the list the owner comes back to
 * names it in a notice and marks its row (S9). One per stack, so another
 * tab's list never shows it.
 */
export function JustSavedProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<JustSaved | null>(null);
  const clear = useCallback(() => {
    setSaved(null);
  }, []);
  const value = useMemo(
    () => ({ saved, announce: setSaved, clear }),
    [saved, clear],
  );
  return <JustSavedContext value={value}>{children}</JustSavedContext>;
}

const ignore = () => {};

/** Tells the list the owner goes back to what was just saved. */
export const useAnnounceSaved = (): ((saved: JustSaved) => void) =>
  use(JustSavedContext)?.announce ?? ignore;

/**
 * The `kind` just saved, for the list on screen: it shows until the list
 * loses focus, such as when the owner opens a row or another form.
 */
export function useJustSaved(kind: JustSaved['kind']): JustSaved | null {
  const context = use(JustSavedContext);
  const clear = context?.clear ?? ignore;
  useFocusEffect(useCallback(() => clear, [clear]));
  const saved = context?.saved ?? null;
  return saved?.kind === kind ? saved : null;
}
