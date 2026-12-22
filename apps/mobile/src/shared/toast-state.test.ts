import { describe, expect, test } from 'bun:test';

import { hideToast, NO_TOAST, showToast } from './toast-state';

describe('toast state (S14: one toast at a time)', () => {
  test('a toast shows with the success tone by default', () => {
    const state = showToast(NO_TOAST, { message: 'Guardaste el insumo Grava' });
    expect(state.shown).toEqual({
      id: 1,
      message: 'Guardaste el insumo Grava',
      tone: 'success',
    });
  });

  test('a new toast replaces the one on screen, with a new id', () => {
    const first = showToast(NO_TOAST, { message: 'Guardaste el insumo Grava' });
    const second = showToast(first, {
      message: 'Guardaste el precio de Grava',
      tone: 'success',
    });
    expect(second.shown).toEqual({
      id: 2,
      message: 'Guardaste el precio de Grava',
      tone: 'success',
    });
  });

  test('the same message again gets a new id, so its time starts over', () => {
    const first = showToast(NO_TOAST, { message: 'Guardaste el insumo Grava' });
    const again = showToast(first, { message: 'Guardaste el insumo Grava' });
    expect(again.shown?.id).toBe(2);
    expect(again.shown?.message).toBe('Guardaste el insumo Grava');
  });

  test('hiding the toast on screen clears it', () => {
    const state = showToast(NO_TOAST, { message: 'Guardaste el insumo Grava' });
    expect(hideToast(state, 1).shown).toBeNull();
  });

  test('the timer of a replaced toast does not hide the new one', () => {
    const first = showToast(NO_TOAST, { message: 'Guardaste el insumo Grava' });
    const second = showToast(first, {
      message: 'Guardaste el precio de Grava',
    });
    expect(hideToast(second, 1)).toBe(second);
  });

  test('hiding with nothing on screen changes nothing', () => {
    expect(hideToast(NO_TOAST, 1)).toBe(NO_TOAST);
  });
});
