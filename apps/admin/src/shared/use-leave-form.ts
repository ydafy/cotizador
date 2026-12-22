import { useBlocker } from '@tanstack/react-router';
import { useState } from 'react';

import type { FormState } from './materials/use-form-save';

/** An address of the panel, as the router gives it. */
export interface FormAddress {
  pathname: string;
  search: object;
}

const neverSame = () => false;

/**
 * Keeps what the owner typed from an accidental exit. Every way out asks
 * first when the form has changes: the panel's own closes through `mayLeave`,
 * and Back or a link through the router. While a save is on its way nothing
 * leaves, so its result is always seen. Closing or reloading the browser tab
 * shows the browser's own question. `sameForm` tells whether two addresses
 * show the same form, in a panel or in a page of its own; without it every
 * other address leaves.
 */
export function useLeaveForm(
  { dirty, busy }: FormState,
  sameForm: (current: FormAddress, next: FormAddress) => boolean = neverSame,
) {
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
    // Such as a filter: the form stays where it is.
    shouldBlockFn: async ({ current, next }) =>
      !sameForm(current, next) && !(await mayLeave()),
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
