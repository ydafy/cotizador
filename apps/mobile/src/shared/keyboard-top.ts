type KeyboardEventName =
  | 'keyboardWillShow'
  | 'keyboardDidShow'
  | 'keyboardWillHide'
  | 'keyboardDidHide';

/** The part of React Native's `Keyboard` that tells where the keyboard is. */
export interface KeyboardSource {
  isVisible: () => boolean;
  metrics: () => { screenY: number } | null | undefined;
  addListener: (
    name: KeyboardEventName,
    listener: (event: { endCoordinates: { screenY: number } }) => void,
  ) => { remove: () => void };
}

/** Where the top edge of the keyboard is on screen, or null while it is closed. */
export function readKeyboardTop(
  keyboard: Pick<KeyboardSource, 'isVisible' | 'metrics'>,
): number | null {
  return keyboard.isVisible() ? (keyboard.metrics()?.screenY ?? null) : null;
}

/**
 * Tells where the top of the keyboard is, now and on every change, until the
 * returned function runs. It reads the keyboard after it subscribes, so a
 * keyboard that moved before that is not lost. iOS tells before the keyboard
 * moves, so the drawing moves with it, but `Keyboard` knows only once it has
 * moved: the "did" events catch a "will" event sent before the subscription.
 * Android sends only the "did" events.
 */
export function watchKeyboardTop(
  keyboard: KeyboardSource,
  onTop: (top: number | null) => void,
): () => void {
  const show: Parameters<KeyboardSource['addListener']>[1] = (event) => {
    onTop(event.endCoordinates.screenY);
  };
  const hide = () => {
    onTop(null);
  };
  const subscriptions = [
    keyboard.addListener('keyboardWillShow', show),
    keyboard.addListener('keyboardDidShow', show),
    keyboard.addListener('keyboardWillHide', hide),
    keyboard.addListener('keyboardDidHide', hide),
  ];
  onTop(readKeyboardTop(keyboard));
  return () => {
    for (const subscription of subscriptions) {
      subscription.remove();
    }
  };
}
