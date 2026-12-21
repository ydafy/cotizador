import { router } from 'expo-router';

import type { SaveReturn } from '../logic/save-return';

/** Moves the owner where `returnAfterSave` says, after a new form saved (S9). */
export const goAfterSave = (target: SaveReturn): void => {
  if (target.to === 'back') {
    router.back();
  } else {
    router.replace(target.href);
  }
};
