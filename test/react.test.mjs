import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement as h, StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { createFormSync, useFormSync, useSyncedField } from '../dist/index.js';

let dom;
let createRoot;
let hydrateRoot;
let createPortal;
const roots = new Set();

before(async () => {
  dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  // React DOM tests for browser event support at import time.
  ({ createRoot, hydrateRoot } = await import('react-dom/client'));
  ({ createPortal } = await import('react-dom'));
});

afterEach(async () => {
  await act(async () => {
    for (const root of roots) root.unmount();
  });
  roots.clear();
  document.body.replaceChildren();
});

after(() => {
  dom.window.close();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  delete globalThis.document;
  delete globalThis.HTMLElement;
  delete globalThis.window;
});

function container() {
  return document.body.appendChild(document.createElement('div'));
}

function mount(target) {
  const root = createRoot(target);
  roots.add(root);
  return root;
}

function type(input, value) {
  // Use the native setter so React observes the same change as a user keystroke.
  const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
  set.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function PhoneForm({ store }) {
  const form = useFormSync(store);
  return h('form', {
    onSubmit(event) {
      event.preventDefault();
      void form.submit();
    },
  },
  h('input', {
    value: form.values.phone,
    onChange: (event) => form.setValue('phone', event.target.value),
  }),
  h('button', { type: 'submit' }, 'Save'),
  h('output', null, form.errors.phone || form.error?.message || form.result || form.status));
}

test('one form, a portal and a separate React root synchronize both ways through retries', async () => {
  let finish;
  let calls = 0;
  const store = createFormSync({
    initialValues: { phone: '' },
    validate: ({ phone }) => phone ? {} : { phone: 'Enter a number' },
    onSubmit: () => {
      calls++;
      return new Promise((resolve, reject) => {
        finish = calls === 1 ? () => reject(new Error('Offline')) : () => resolve('Sent');
      });
    },
  });
  const [main, portal, independent] = [container(), container(), container()];
  await act(async () => {
    mount(main).render(h(StrictMode, null,
      h(PhoneForm, { store }), createPortal(h(PhoneForm, { store }), portal)));
    mount(independent).render(h(PhoneForm, { store }));
  });

  function check(phone, message) {
    for (const target of [main, portal, independent]) {
      assert.equal(target.querySelector('input').value, phone);
      assert.equal(target.querySelector('output').textContent, message);
    }
  }

  check('', 'idle');
  await act(async () => portal.querySelector('button').click());
  check('', 'Enter a number');
  assert.equal(calls, 0);
  await act(async () => type(independent.querySelector('input'), '123'));
  check('123', 'idle');
  await act(async () => {
    main.querySelector('button').click();
    portal.querySelector('button').click();
  });
  check('123', 'submitting');
  assert.equal(calls, 1);
  await act(async () => finish());
  check('123', 'Offline');
  await act(async () => type(portal.querySelector('input'), '456'));
  check('456', 'idle');
  await act(async () => independent.querySelector('button').click());
  assert.equal(calls, 2);
  await act(async () => finish());
  check('456', 'Sent');
  await act(async () => store.reset());
  check('', 'idle');
});

test('a field renders on its own value or error change only', async () => {
  const store = createFormSync({
    initialValues: { phone: '', city: '' },
    validate: ({ phone }) => phone ? {} : { phone: 'Required' },
    onSubmit() {},
  });
  const renders = { phone: 0, city: 0 };
  function Field({ name }) {
    const field = useSyncedField(store, name);
    renders[name]++;
    return h('input', {
      value: field.value,
      placeholder: field.error,
      onChange: (event) => field.setValue(event.target.value),
    });
  }
  const target = container();
  await act(async () => {
    mount(target).render(h('div', null, h(Field, { name: 'phone' }), h(Field, { name: 'city' })));
  });
  const [phone, city] = target.querySelectorAll('input');
  const baseline = { ...renders };
  await act(async () => { await store.submit(); });
  assert.equal(phone.placeholder, 'Required');
  assert.equal(renders.city, baseline.city);
  await act(async () => type(phone, '555'));
  assert.equal(store.getSnapshot().values.phone, '555');
  assert.equal(phone.placeholder, '');
  assert.equal(renders.city, baseline.city);
  const phoneRenders = renders.phone;
  await act(async () => store.setValue('city', 'Kazan'));
  assert.equal(city.value, 'Kazan');
  assert.equal(renders.phone, phoneRenders);
  const beforeSubmit = { ...renders };
  await act(async () => { await store.submit(); });
  assert.deepEqual(renders, beforeSubmit);
});

test('StrictMode unmount and switching field or store release old subscriptions', async () => {
  const active = new Set();
  function trackedStore() {
    const store = createFormSync({ initialValues: { a: '', b: '' }, onSubmit() {} });
    return {
      ...store,
      subscribe(listener) {
        const unsubscribe = store.subscribe(listener);
        active.add(unsubscribe);
        return () => {
          active.delete(unsubscribe);
          unsubscribe();
        };
      },
    };
  }
  const first = trackedStore();
  const second = trackedStore();
  function Field({ store, name }) {
    const { value, setValue } = useSyncedField(store, name);
    return h('input', { value, onChange: (event) => setValue(event.target.value) });
  }
  const target = container();
  const root = mount(target);
  const render = (store, name) => act(async () => {
    root.render(h(StrictMode, null, h(Field, { store, name })));
  });

  await render(first, 'a');
  assert.equal(active.size, 1);
  await render(first, 'b');
  await act(async () => type(target.querySelector('input'), 'first'));
  assert.deepEqual(first.getSnapshot().values, { a: '', b: 'first' });
  await render(second, 'b');
  assert.equal(active.size, 1);
  assert.equal(target.querySelector('input').value, '');
  await act(async () => type(target.querySelector('input'), 'second'));
  assert.equal(second.getSnapshot().values.b, 'second');
  assert.equal(first.getSnapshot().values.b, 'first');
  await act(async () => root.unmount());
  roots.delete(root);
  assert.equal(active.size, 0);
});

test('hydration uses the initial snapshot and then picks up pre-hydration edits', async () => {
  const store = createFormSync({ initialValues: { phone: 'server' }, onSubmit() {} });
  function Summary() {
    const { values } = useFormSync(store);
    const phone = useSyncedField(store, 'phone');
    return h('p', null, values.phone + '/' + phone.value);
  }
  const target = container();
  target.innerHTML = renderToString(h(Summary));
  assert.equal(target.textContent, 'server/server');
  store.setValue('phone', 'client');
  const errors = [];
  await act(async () => {
    roots.add(hydrateRoot(target, h(Summary), {
      onRecoverableError: (error) => errors.push(error),
    }));
  });
  assert.deepEqual(errors, []);
  assert.equal(target.textContent, 'client/client');
});

test('React Hook Form and a controlled input use one phone submission', async t => {
  const { build } = await import('esbuild');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const dir = await mkdtemp('.pack-test-example-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build({
    entryPoints: ['examples/react-hook-form.tsx'], jsx: 'automatic', bundle: true,
    platform: 'node', format: 'esm', packages: 'external', outfile: dir + '/example.mjs',
  });
  const { pathToFileURL } = await import('node:url');
  const { MixedPhoneForms } = await import(pathToFileURL(dir + '/example.mjs').href);
  const target = container();
  const root = mount(target);
  const requests = [];
  const sendPhone = (phone, signal) => new Promise(resolve => requests.push({ phone, signal, resolve }));
  await act(async () => root.render(h(StrictMode, null, h(MixedPhoneForms, { sendPhone }))));
  const [plain, rhf] = target.querySelectorAll('form');
  const submit = form => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await act(async () => { submit(rhf); });
  assert.equal(requests.length, 0);
  assert.equal(target.querySelectorAll('[aria-invalid="true"]').length, 2);
  const [first, second] = target.querySelectorAll('input');
  await act(async () => type(first, '+1 202 555 0111'));
  assert.equal(second.value, first.value);
  await act(async () => type(second, '+1 202 555 0112'));
  assert.equal(first.value, second.value);
  await act(async () => { submit(plain); submit(rhf); });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].phone, '+12025550112');
  await act(async () => type(first, '+1 202 555 0113'));
  assert.equal(requests[0].signal.aborted, true);
  await act(async () => { requests[0].resolve(); });
  assert.equal(target.querySelector('[role=status]').textContent, '');
  await act(async () => { submit(rhf); });
  await act(async () => { requests[1].resolve(); });
  assert.equal(target.querySelector('[role=status]').textContent, 'Phone number sent.');
});
