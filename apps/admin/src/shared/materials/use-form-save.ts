import { createSubmitGuard } from '@cotizador/auth/submit-guard';
import { useEffect, useRef, useState } from 'react';

import type { SaveError, SaveResult } from './save-materials';

/** What the panel must know about the form it shows. */
export interface FormState {
  /** Something was typed or chosen and is not saved. */
  dirty: boolean;
  /** A save is on its way. */
  busy: boolean;
}

export const CLEAN_FORM: FormState = { dirty: false, busy: false };

/**
 * One save at a time for a form of the panel: a double click or an Enter
 * while it saves, or after it saved, sends nothing. A save that answers after
 * the form is gone does not move the owner. What it saves, and why that can
 * fail (`ErrorKey`), belong to each form. `onState` must be stable.
 */
export function useFormSave<Input, Row, ErrorKey = SaveError>({
  dirty,
  onSave,
  onSaved,
  onState,
}: {
  dirty: boolean;
  onSave: (input: Input) => Promise<SaveResult<Row, ErrorKey>>;
  onSaved: (row: Row) => void;
  onState: (state: FormState) => void;
}) {
  const [guard] = useState(createSubmitGuard);
  const saved = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  useEffect(() => {
    guard.enter();
    return () => {
      guard.leave();
    };
  }, [guard]);
  useEffect(() => {
    onState({ dirty, busy });
  }, [dirty, busy, onState]);
  useEffect(
    () => () => {
      onState(CLEAN_FORM);
    },
    [onState],
  );

  return {
    busy,
    error,
    /** An error was about the values before this edit. */
    clearError: () => {
      setError(null);
    },
    /** Runs a submit, unless one is running or already saved. */
    submit: (task: () => Promise<void>) => {
      if (!saved.current) {
        void guard.run(task);
      }
    },
    /** Sends the parsed values. Returns the error, or null when they are saved. */
    send: async (input: Input): Promise<ErrorKey | null> => {
      setError(null);
      setBusy(true);
      const result = await onSave(input);
      if (result.ok) {
        // Still busy: the form is about to go.
        saved.current = true;
        if (guard.present()) {
          onSaved(result.row);
        }
        return null;
      }
      setBusy(false);
      setError(result.error);
      return result.error;
    },
  };
}
