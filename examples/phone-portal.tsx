'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createFormSync, useFormSync, type FormSyncStore } from 'react-form-sync';

export type PhoneValues = { phone: string };
export type PhoneStore = FormSyncStore<PhoneValues>;
export type SendPhone = (phone: string, signal: AbortSignal) => Promise<void>;

const normalize = (phone: string) => phone.replace(/[\s()-]/g, '');

export function usePhoneStore(sendPhone: SendPhone) {
  // Keep the draft across parent renders, even when the callback changes.
  const sender = useRef(sendPhone);
  useEffect(() => { sender.current = sendPhone; }, [sendPhone]);

  const [store] = useState(() => createFormSync<PhoneValues>({
    initialValues: { phone: '' },
    validate: ({ phone }) => /^\+[1-9]\d{6,14}$/.test(normalize(phone))
      ? {}
      : { phone: 'Enter an international number starting with + and the country code.' },
    onSubmit: ({ phone }, { signal }) => sender.current(normalize(phone), signal),
  }));
  // Only the owner cancels on unmount. Closing the portal keeps the draft.
  useEffect(() => () => store.reset(), [store]);
  return store;
}

export function PhoneForm({ store, title }: { store: PhoneStore; title: string }) {
  const id = useId();
  const { values, errors, status, setValue, submit, reset } = useFormSync(store);
  const pending = status === 'submitting';
  return (
    <form aria-label={title} noValidate onSubmit={(event) => {
      event.preventDefault();
      void submit();
    }}>
      <label htmlFor={id}>Phone number</label>
      <input id={id} type="tel" name="phone" autoComplete="tel" required
        value={values.phone} onChange={(event) => setValue('phone', event.currentTarget.value)}
        aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? id + '-error' : undefined} />
      {errors.phone && <span id={id + '-error'}>{errors.phone}</span>}
      <button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send'}</button>
      <button type="button" onClick={reset}>{pending ? 'Cancel' : 'Reset'}</button>
    </form>
  );
}

/** Mount one live region per shared form to avoid duplicate announcements. */
export function PhoneFeedback({ store }: { store: PhoneStore }) {
  const { status, errors } = useFormSync(store);
  const message = {
    idle: '',
    invalid: errors.phone,
    submitting: 'Sending…',
    success: 'Phone number sent.',
    error: 'Could not send. Please retry.',
  };
  return <p role="status">{message[status]}</p>;
}

/** Pass a mounted DOM node outside the page form, or null until it exists. */
export function PhonePortal({ sendPhone, target }: {
  sendPhone: SendPhone;
  target: Element | DocumentFragment | null;
}) {
  const store = usePhoneStore(sendPhone);
  return (
    <>
      <PhoneForm store={store} title="Page form" />
      {target && createPortal(<PhoneForm store={store} title="Portal form" />, target)}
      <PhoneFeedback store={store} />
    </>
  );
}
