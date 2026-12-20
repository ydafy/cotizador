import { useFocusEffect } from 'expo-router';
import { useMemo, useState } from 'react';

import {
  createSubmitGuard,
  presentWhileFocused,
  type SubmitGuard,
} from './submit-guard';

/**
 * The submit guard of a form that has its own screen: one save at a time,
 * and `present` only while the screen has focus, so a save that answers
 * after Back does not navigate again (presentWhileFocused). The screen keeps
 * it, passes it to its form, and wraps its header Back with `leavingFirst`,
 * whose navigation starts before the focus goes.
 */
export function useFormGuard(): SubmitGuard {
  const [guard] = useState(createSubmitGuard);
  useFocusEffect(useMemo(() => presentWhileFocused(guard), [guard]));
  return guard;
}
