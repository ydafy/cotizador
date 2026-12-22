import { describe, expect, test } from 'bun:test';

import {
  readKeyboardTop,
  watchKeyboardTop,
  type KeyboardSource,
} from './keyboard-top';

/** A keyboard that, like React Native's, knows its place on the "did" events. */
function fakeKeyboard() {
  let top: number | null = null;
  const listeners = new Map<
    string,
    Set<Parameters<KeyboardSource['addListener']>[1]>
  >();
  return {
    isVisible: () => top !== null,
    metrics: () => (top === null ? undefined : { screenY: top }),
    addListener: (name, listener) => {
      const named = listeners.get(name) ?? new Set();
      listeners.set(name, named.add(listener));
      return {
        remove: () => {
          named.delete(listener);
        },
      };
    },
    send(name: Parameters<KeyboardSource['addListener']>[0], screenY = 0) {
      if (name === 'keyboardDidShow') {
        top = screenY;
      } else if (name === 'keyboardDidHide') {
        top = null;
      }
      for (const listener of listeners.get(name) ?? []) {
        listener({ endCoordinates: { screenY } });
      }
    },
  } satisfies KeyboardSource & Record<string, unknown>;
}

function watch(keyboard: KeyboardSource) {
  const seen: { top: number | null } = { top: readKeyboardTop(keyboard) };
  const stop = watchKeyboardTop(keyboard, (top) => {
    seen.top = top;
  });
  return { seen, stop };
}

describe('watchKeyboardTop', () => {
  test('the first read gives the place of an open keyboard, or null', () => {
    const keyboard = fakeKeyboard();
    expect(readKeyboardTop(keyboard)).toBeNull();
    keyboard.send('keyboardDidShow', 631);
    expect(readKeyboardTop(keyboard)).toBe(631);
  });

  test('sees a keyboard that opened between the first read and the subscription', () => {
    const keyboard = fakeKeyboard();
    let top = readKeyboardTop(keyboard);
    keyboard.send('keyboardDidShow', 631);
    watchKeyboardTop(keyboard, (next) => {
      top = next;
    });
    expect(top).toBe(631);
  });

  test('sees a keyboard that closed between the first read and the subscription', () => {
    const keyboard = fakeKeyboard();
    keyboard.send('keyboardDidShow', 631);
    let top = readKeyboardTop(keyboard);
    keyboard.send('keyboardDidHide');
    watchKeyboardTop(keyboard, (next) => {
      top = next;
    });
    expect(top).toBeNull();
  });

  test('on iOS, sees a keyboard whose "will show" came before the subscription', () => {
    const keyboard = fakeKeyboard();
    keyboard.send('keyboardWillShow', 560);
    const { seen } = watch(keyboard);
    keyboard.send('keyboardDidShow', 560);
    expect(seen.top).toBe(560);
  });

  test('on iOS, moves before the keyboard does', () => {
    const keyboard = fakeKeyboard();
    const { seen } = watch(keyboard);
    keyboard.send('keyboardWillShow', 560);
    expect(seen.top).toBe(560);
    keyboard.send('keyboardDidShow', 560);
    keyboard.send('keyboardWillHide');
    expect(seen.top).toBeNull();
  });

  test('on Android, follows the "did" events', () => {
    const keyboard = fakeKeyboard();
    const { seen } = watch(keyboard);
    keyboard.send('keyboardDidShow', 631);
    expect(seen.top).toBe(631);
    keyboard.send('keyboardDidHide');
    expect(seen.top).toBeNull();
  });

  test('stops telling after the cleanup', () => {
    const keyboard = fakeKeyboard();
    const { seen, stop } = watch(keyboard);
    stop();
    keyboard.send('keyboardWillShow', 560);
    keyboard.send('keyboardDidShow', 560);
    expect(seen.top).toBeNull();
  });
});
