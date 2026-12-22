import { useBlocker } from '@tanstack/react-router';
import { useState } from 'react';

import { sameForm } from '../logic/material-filter';
import type { FormState } from './use-form-save';

/**
 * Keeps what the owner typed from an accidental exit. Every way out asks
 * first when the form has changes: the panel's own closes through `mayLeave`,
 * and Back or a link through the router. While a save is on its way nothing
 * leaves, so its result is always seen. Closing or reloading the browser tab
 * shows the browser's own question.
 */
export function useLeaveForm({ dirty, busy }: FormState) {
  const [question, setQuestion] = useState<{
    answer: (leave: boolean) => void;
  } | null>(null);

  const mayLeave = (): Promise<boolean> =>
    busy || !dirty
      ? Promise.resolve(!busy)
      : new Promise((resolve) => {
          setQuestion({ answer: resolve });
        });

  useBlocker({
    disabled: !dirty && !busy,
    enableBeforeUnload: true,
    // A filter that changes in the address leaves the form where it is.
    shouldBlockFn: async ({ current, next }) =>
      !sameForm(current.search, next.search) && !(await mayLeave()),
  });

  return {
    mayLeave,
    asking: question !== null,
    answer: (leave: boolean) => {
      setQuestion(null);
      question?.answer(leave);
    },
  };
}
