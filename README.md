# React Form Sync

[Live demo](https://react-form-sync-lab.yanton.chatgpt.site/) · [По-русски](README.ru.md) · [Examples](https://github.com/AntonRychagov/react-form-sync/tree/main/examples) · [Contributing](https://github.com/AntonRychagov/react-form-sync/blob/main/CONTRIBUTING.md) · [Report an issue](https://github.com/AntonRychagov/react-form-sync/issues/new?template=feedback.yml)

A customer starts typing in a page form, opens a modal, and submits there. Both views should show the same values, validation errors and receipt. During a slow request, a click in either place should reuse the pending submission.

React Form Sync gives those views a single in-memory store. Pass it to components in the same tree, a portal or separate React roots on the same page. Each store has its own lifecycle. React 18 and 19 are supported. The package has no runtime dependencies beyond the React peer.

## Try 0.1.0

Download the [test package](https://react-form-sync-lab.yanton.chatgpt.site/react-form-sync-0.1.0.tgz) and run this in an existing React project.

```sh
npm install ./react-form-sync-0.1.0.tgz
```

You can also build from source with Node.js 24 and npm. Run `npm ci`, then `npm run check` and `npm pack`. Install the resulting tarball in a consumer app. The command above uses a local file and needs no registry release.

## Two forms, one submit

```tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { createFormSync, useFormSync } from 'react-form-sync';

export function Contact({ portal }: { portal: Element }) {
  const [store] = useState(() => createFormSync({
    initialValues: { phone: '' },
    validate: ({ phone }) => phone.trim() ? {} : { phone: 'Enter a phone number' },
    async onSubmit(values, { signal }) {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
        signal,
      });
      if (!response.ok) throw new Error('Try again');
      return 'Request received';
    },
  }));

  const { values, errors, setValue, status, result, submit } = useFormSync(store);
  const view = (
    <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label>
        Phone
        <input type="tel" value={values.phone}
          onChange={event => setValue('phone', event.currentTarget.value)} />
      </label>
      {errors.phone && <span role="alert">{errors.phone}</span>}
      <button disabled={status === 'submitting'}>Send</button>
      {status === 'error' && <p role="alert">Please try again.</p>}
      {status === 'success' && <p role="status">{result}</p>}
    </form>
  );
  return <>{view}{createPortal(view, portal)}</>;
}
```

Supply a mounted DOM node outside the first form and your own endpoint. For individually mounted views, pass the same store as a prop and call the hook in each view. [Phone and portal](https://github.com/AntonRychagov/react-form-sync/blob/main/examples/phone-portal.tsx) and [React Hook Form](https://github.com/AntonRychagov/react-form-sync/blob/main/examples/react-hook-form.tsx) show complete components.

## API

| Call | Behavior |
| --- | --- |
| `createFormSync<T, R>(options)` | Takes `initialValues`, an optional synchronous `validate` and a required `onSubmit(values, { signal })`. Returns a store. |
| `useFormSync(store)` | Subscribes to the whole snapshot and returns its fields alongside stable actions. |
| `useSyncedField(store, key)` | Returns `{ value, error, setValue }`. Only changes to this field or its error trigger updates through this subscription. |
| `setValue(key, value)` | Replaces one field. Uses `Object.is` to skip unchanged values. |
| `setValues(patch)` | Merges top-level fields with one notification. |
| `submit()` | Resolves to a snapshot. Calls during the same pending submission return the same promise. |
| `reset()` | Cancels pending work and restores the original values and idle state. |
| `getSnapshot()`, `subscribe(listener)` | Read or subscribe outside React. The return value of `subscribe` removes that listener. |
| `getServerSnapshot()` | Reads the initial snapshot for server rendering and hydration. |

`react-form-sync/core` exports the store and core types without importing React. Both package entry points ship as ESM and CommonJS with TypeScript declarations.

### Reading a result

```ts
const next = await store.submit();
if (next.status === 'success') console.log(next.result);
if (next.status === 'invalid') console.log(next.errors);
if (next.status === 'error') console.error(next.error);
```

- Snapshots contain `values`, `isDirty`, `errors`, `status`, `result` and `error`. The initial status is `idle`. Dirty state compares against the initial values, even after success.
- Validation runs on submit. Return an object keyed by field name, with one message per field. Empty strings are ignored. Returning a promise or throwing produces `error`. Validation errors produce `invalid` and skip the handler.
- Once valid, the status becomes `submitting`. A resolved handler produces `success`. A thrown exception or rejected promise produces `error` with the original error value. A later submit retries.
- A real edit clears previous messages and results. An edit or reset during submission aborts the signal and settles the old promise with the replacement `idle` snapshot. Late responses are ignored. Pass the signal to the transport. A server may already have processed the request, so use server-side idempotency for operations that require it.

### Scope

Use a plain object with top-level fields. The snapshot, values and errors are shallowly frozen. Replace nested objects instead of mutating them. Keep one store per logical form, and create fresh stores per server request. For separate tabs, devices or reload persistence, provide a separate transport or persistence layer. The library stores no data outside memory and makes no requests of its own.

## Local development

Run `npm run demo` to serve the standalone demo on localhost. Re-run after edits. `npm run demo:build` also creates a portable `demo-dist/index.html`. The hosted demo accepts an optional one-click vote. The offline demo only prepares local notes. Neither sends the example contact fields.

Maintained by [Anton Rychagov](https://github.com/AntonRychagov). [MIT](LICENSE).
