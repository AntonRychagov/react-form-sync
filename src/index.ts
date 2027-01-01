'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { FormSnapshot, FormSyncStore } from './core.js';

export * from './core.js';

export type SyncedForm<T extends object, R = void> = FormSnapshot<T, R> &
  Pick<FormSyncStore<T, R>, 'setValue' | 'setValues' | 'submit' | 'reset'>;

export interface SyncedField<V> {
  readonly value: V;
  readonly error: string | undefined;
  readonly setValue: (value: V) => void;
}

/** Subscribe to the entire form with stable actions shared across all views. */
export function useFormSync<T extends object, R>(store: FormSyncStore<T, R>): SyncedForm<T, R> {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return useMemo(() => ({
    ...state,
    setValue: store.setValue,
    setValues: store.setValues,
    submit: store.submit,
    reset: store.reset,
  }), [store, state]);
}

/** Subscribe to one field. Other fields and submit status alone do not trigger renders. */
export function useSyncedField<T extends object, R, K extends keyof T>(
  store: FormSyncStore<T, R>,
  name: K,
): SyncedField<T[K]> {
  const [getField, getServerField] = useMemo(() => {
    const setValue = (value: T[K]) => store.setValue(name, value);

    function select(read: () => FormSnapshot<T, R>) {
      // Cache the selection per hook and per reader. React can call both
      // readers during hydration and expects stable references from each.
      let last: SyncedField<T[K]> | undefined;
      return () => {
        const { values, errors } = read();
        const value = values[name];
        const error = Object.prototype.hasOwnProperty.call(errors, name) ? errors[name] : undefined;
        if (!last || !Object.is(value, last.value) || error !== last.error) {
          last = { value, error, setValue };
        }
        return last;
      };
    }

    return [select(store.getSnapshot), select(store.getServerSnapshot)] as const;
  }, [store, name]);
  return useSyncExternalStore(store.subscribe, getField, getServerField);
}
