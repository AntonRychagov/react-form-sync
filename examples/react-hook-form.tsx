'use client';

import { useId } from 'react';
import { useController, useForm } from 'react-hook-form';
import { useFormSync } from 'react-form-sync';
import {
  PhoneFeedback,
  PhoneForm,
  usePhoneStore,
  type PhoneStore,
  type PhoneValues,
  type SendPhone,
} from './phone-portal.js';

export function ReactHookPhone({ store }: { store: PhoneStore }) {
  const id = useId();
  const { values, errors, status, setValue, submit } = useFormSync(store);
  // The store owns values, validation and the request. RHF handles local
  // registration, focus and touched state. External edits flow in via values.
  const { control, handleSubmit } = useForm<PhoneValues>({
    values,
    resetOptions: { keepTouched: true },
  });
  const { field } = useController({ control, name: 'phone' });
  const pending = status === 'submitting';

  return (
    <form aria-label="React Hook Form" noValidate onSubmit={handleSubmit(() => submit())}>
      <label htmlFor={id}>Phone number</label>
      <input {...field} id={id} type="tel" autoComplete="tel" required
        aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? id + '-error' : undefined}
        onChange={(event) => {
          // Only user edits write back. No watch + reset feedback loop.
          const next = event.currentTarget.value;
          field.onChange(next);
          setValue(field.name, next);
        }} />
      {errors.phone && <span id={id + '-error'}>{errors.phone}</span>}
      <button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send'}</button>
    </form>
  );
}

/** A regular controlled form and an RHF form share one submission. */
export function MixedPhoneForms({ sendPhone }: { sendPhone: SendPhone }) {
  const store = usePhoneStore(sendPhone);
  return (
    <>
      <PhoneForm store={store} title="Page form" />
      <ReactHookPhone store={store} />
      <PhoneFeedback store={store} />
    </>
  );
}
