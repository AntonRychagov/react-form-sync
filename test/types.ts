import {
  createFormSync,
  useFormSync,
  useSyncedField,
  type FieldErrors,
  type FormSnapshot,
  type FormSyncStore,
  type SyncedField,
} from 'react-form-sync';
import type { FormSyncOptions } from 'react-form-sync/core';

interface Profile {
  phone: string;
  consent: boolean;
}

interface Receipt {
  id: number;
}

declare function expectType<T>(value: T): void;

const initialValues: Profile = { phone: '', consent: false };
const store = createFormSync({
  initialValues,
  validate(values): FieldErrors<Profile> {
    // @ts-expect-error validators receive read-only values
    values.phone = '123';
    return values.phone ? {} : { phone: 'Enter a number' };
  },
  async onSubmit(values, { signal }) {
    expectType<AbortSignal>(signal);
    expectType<boolean>(values.consent);
    return { id: 1 };
  },
});

expectType<FormSyncStore<Profile, Receipt>>(store);
expectType<Promise<FormSnapshot<Profile, Receipt>>>(store.submit());
store.setValue('phone', '555');
store.setValues({ consent: true });

// @ts-expect-error values must match the selected field
store.setValue('consent', 'yes');
// @ts-expect-error unknown patch key
store.setValues({ unknown: 'value' });
// @ts-expect-error snapshot values are read-only
store.getSnapshot().values.consent = true;
// @ts-expect-error snapshot errors are read-only
store.getSnapshot().errors.phone = 'Bad number';
// @ts-expect-error the explicitly declared result type must match onSubmit
createFormSync<Profile, Receipt>({ initialValues, onSubmit: () => 'ok' });

export function useProfile() {
  const form = useFormSync(store);
  const phone = useSyncedField(store, 'phone');
  expectType<SyncedField<string>>(phone);
  expectType<string | undefined>(phone.error);
  phone.setValue('555');
  // @ts-expect-error setters preserve their specific field type
  phone.setValue(false);
  // @ts-expect-error unknown field
  useSyncedField(store, 'address');
  if (form.status === 'success') {
    expectType<number>(form.result.id);
  } else {
    expectType<undefined>(form.result);
  }
  if (form.status === 'error') {
    // @ts-expect-error arbitrary rejections must first be narrowed
    expectType<Error>(form.error);
  }
  return form;
}

const sync: FormSyncOptions<Profile> = { initialValues, onSubmit() {} };
expectType<FormSyncStore<Profile, void>>(createFormSync(sync));
