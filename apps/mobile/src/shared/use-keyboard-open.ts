import { useSyncExternalStore } from 'react';
import { Keyboard } from 'react-native';

const subscribe = (onChange: () => void) => {
  const show = Keyboard.addListener('keyboardDidShow', onChange);
  const hide = Keyboard.addListener('keyboardDidHide', onChange);
  return () => {
    show.remove();
    hide.remove();
  };
};

const isOpen = () => Keyboard.isVisible();

/** Whether the software keyboard is open, also when it was before mounting. */
export const useKeyboardOpen = (): boolean =>
  useSyncExternalStore(subscribe, isOpen);
