import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import { createFormSync } from '../dist/core.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function createStore(options = {}) {
  return createFormSync({
    initialValues: { phone: '', consent: false },
    onSubmit: () => 'saved',
    ...options,
  });
}

test('stores own their snapshots and do not mutate the caller’s initial values', () => {
  const initialValues = { phone: '123', consent: false };
  const first = createStore({ initialValues });
  const second = createStore({ initialValues });
  const initial = first.getSnapshot();
  assert.equal(first.getSnapshot(), initial);
  assert.equal(first.getServerSnapshot(), initial);
  assert.equal(initial.status, 'idle');
  assert.equal(initial.isDirty, false);
  assert.deepEqual(initial.errors, {});
  assert.ok(Object.isFrozen(initial));
  assert.ok(Object.isFrozen(initial.values));
  assert.ok(Object.isFrozen(initial.errors));

  initialValues.phone = 'changed outside';
  first.setValue('phone', '456');
  assert.equal(initial.values.phone, '123');
  assert.equal(first.getSnapshot().values.phone, '456');
  assert.equal(second.getSnapshot().values.phone, '123');
  assert.equal(first.getServerSnapshot(), initial);
  first.reset();
  assert.deepEqual(first.getSnapshot(), initial);
});

test('patches are atomic, read consistently by subscribers and skip unchanged values', () => {
  const store = createStore();
  const seen = [];
  const unsubscribe = store.subscribe(() => seen.push(store.getSnapshot()));
  const initial = store.getSnapshot();
  store.setValue('phone', '');
  store.setValues({});
  store.setValues({ phone: '', consent: false });
  assert.equal(store.getSnapshot(), initial);
  assert.deepEqual(seen, []);

  store.setValues({ phone: '123', consent: true });
  assert.equal(seen.length, 1);
  assert.equal(seen[0], store.getSnapshot());
  assert.equal(seen[0].isDirty, true);
  assert.deepEqual(seen[0].values, { phone: '123', consent: true });
  store.setValues({ phone: '' });
  assert.equal(store.getSnapshot().isDirty, true);
  store.setValue('consent', false);
  assert.equal(store.getSnapshot().isDirty, false);
  unsubscribe();
  unsubscribe();
  store.setValue('phone', '456');
  assert.equal(seen.length, 3);
});

test('validation runs only on submit, ignores blank messages and prevents invalid writes', async () => {
  let validations = 0;
  let submissions = 0;
  const store = createStore({
    validate: ({ phone }) => {
      validations++;
      return { phone: phone ? '' : 'Required', consent: '   ' };
    },
    onSubmit: () => ++submissions,
  });
  store.setValue('consent', true);
  assert.equal(validations, 0);
  const invalid = await store.submit();
  assert.equal(invalid, store.getSnapshot());
  assert.equal(invalid.status, 'invalid');
  assert.deepEqual(invalid.errors, { phone: 'Required' });
  assert.equal(submissions, 0);
  store.setValue('consent', true);
  assert.equal(store.getSnapshot(), invalid);
  store.setValue('phone', '123');
  assert.deepEqual(store.getSnapshot().errors, {});
  assert.equal(store.getSnapshot().status, 'idle');

  const saved = await store.submit();
  assert.equal(saved.status, 'success');
  assert.equal(saved.result, 1);
  assert.equal(validations, 2);
  assert.equal(submissions, 1);
  store.setValue('phone', '456');
  assert.equal(store.getSnapshot().status, 'idle');
  assert.equal(store.getSnapshot().result, undefined);
});

test('concurrent and reentrant submits share one operation and the same result', async () => {
  const gate = deferred();
  const states = [];
  let fromSubscriber;
  let fromHandler;
  let calls = 0;
  const store = createStore({
    onSubmit(values, { signal }) {
      calls++;
      assert.equal(values.phone, '123');
      assert.equal(signal.aborted, false);
      fromHandler = store.submit();
      return gate.promise;
    },
  });
  store.setValue('phone', '123');
  store.subscribe(() => {
    const { status } = store.getSnapshot();
    states.push(status);
    if (status === 'submitting') fromSubscriber = store.submit();
  });
  const pending = store.submit();
  assert.equal(store.getSnapshot().status, 'submitting');
  store.setValues({ phone: '123' });
  assert.equal(store.submit(), pending);
  await tick();
  assert.equal(fromSubscriber, pending);
  assert.equal(fromHandler, pending);
  assert.equal(calls, 1);
  gate.resolve({ id: 7 });
  const saved = await pending;
  assert.equal(saved, store.getSnapshot());
  assert.deepEqual(saved.result, { id: 7 });
  assert.deepEqual(states, ['submitting', 'success']);
});

test('an async validator is rejected without sending data or leaking a rejection', async () => {
  let sent = false;
  const store = createStore({
    async validate() {
      throw new Error('Rejected asynchronously');
    },
    onSubmit() { sent = true; },
  });
  const snapshot = await store.submit();
  await tick();
  assert.equal(snapshot.status, 'error');
  assert.ok(snapshot.error instanceof TypeError);
  assert.equal(sent, false);
});

test('a broken subscriber cannot block other listeners or stall a submission', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'reportError');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'reportError', original);
    else delete globalThis.reportError;
  });
  const reported = [];
  globalThis.reportError = (error) => reported.push(error);
  const problem = new Error('Broken view');
  const store = createStore();
  const seen = [];
  store.subscribe(() => { throw problem; });
  store.subscribe(() => seen.push(store.getSnapshot().status));
  assert.equal((await store.submit()).status, 'success');
  assert.deepEqual(seen, ['submitting', 'success']);
  assert.deepEqual(reported, [problem, problem]);
});

test('a subscriber can cancel before transport starts', async () => {
  let sent = false;
  const store = createStore({ onSubmit() { sent = true; } });
  store.subscribe(() => {
    if (store.getSnapshot().status === 'submitting') store.reset();
  });
  assert.equal((await store.submit()).status, 'idle');
  assert.equal(sent, false);
});

test('a submit inside a terminal notification still joins that operation', async () => {
  for (const status of ['success', 'invalid', 'error']) {
    let attempts = 0;
    let joined;
    const store = createStore({
      validate() {
        attempts++;
        return status === 'invalid' ? { phone: 'Required' } : {};
      },
      onSubmit() {
        if (status === 'error') throw new Error('Rejected');
        return 'saved';
      },
    });
    const unsubscribe = store.subscribe(() => {
      if (store.getSnapshot().status !== status) return;
      unsubscribe();
      joined = store.submit();
    });
    const original = store.submit();
    assert.equal((await original).status, status);
    assert.equal(joined, original);
    assert.equal(attempts, 1);
  }
});

test('an edit during a success notification can launch a new, independent submission', async () => {
  const gate = deferred();
  const store = createStore({
    onSubmit: ({ phone }) => phone ? gate.promise : 'first',
  });
  let replacement;
  const unsubscribe = store.subscribe(() => {
    if (store.getSnapshot().status !== 'success') return;
    unsubscribe();
    store.setValue('phone', '555');
    replacement = store.submit();
  });
  const saved = await store.submit();
  assert.equal(saved.result, 'first');
  assert.equal(store.getSnapshot().status, 'submitting');
  assert.equal(store.submit(), replacement);
  gate.resolve('second');
  assert.equal((await replacement).result, 'second');
});

test('abort listeners can start a replacement using the edited values immediately', async () => {
  const old = deferred();
  let replacement;
  const store = createStore({
    onSubmit({ phone }, { signal }) {
      if (phone) return phone;
      signal.addEventListener('abort', () => { replacement = store.submit(); });
      return old.promise;
    },
  });
  const pending = store.submit();
  store.setValue('phone', '555');
  assert.equal((await pending).status, 'idle');
  const latest = await replacement;
  assert.equal(latest.result, '555');
  old.resolve('old');
  await tick();
  assert.equal(store.getSnapshot(), latest);
});

test('each subscription to the same callback can be removed independently', () => {
  const store = createStore();
  const seen = [];
  const listener = () => seen.push(store.getSnapshot().values.phone);
  const stopFirst = store.subscribe(listener);
  const stopSecond = store.subscribe(listener);
  store.setValue('phone', '1');
  stopFirst();
  store.setValue('phone', '2');
  stopSecond();
  store.setValue('phone', '3');
  assert.deepEqual(seen, ['1', '1', '2']);
});

for (const failure of ['validation exception', 'handler exception', 'promise rejection']) {
  test(`${failure} becomes shared error state and can be retried`, async () => {
    const problem = new Error('Try again');
    let healthy = false;
    let calls = 0;
    const store = createStore({
      validate() {
        if (!healthy && failure === 'validation exception') throw problem;
        return {};
      },
      onSubmit() {
        calls++;
        if (healthy) return 'saved';
        if (failure === 'handler exception') throw problem;
        return Promise.reject(problem);
      },
    });
    const failed = await store.submit();
    assert.equal(failed, store.getSnapshot());
    assert.equal(failed.status, 'error');
    assert.equal(failed.error, problem);
    assert.equal(failed.result, undefined);
    assert.equal(calls, failure === 'validation exception' ? 0 : 1);
    healthy = true;
    const saved = await store.submit();
    assert.equal(saved.status, 'success');
    assert.equal(saved.result, 'saved');
    assert.equal(saved.error, undefined);
    store.reset();
    assert.equal(store.getSnapshot().status, 'idle');
    assert.equal(store.getSnapshot().result, undefined);
  });
}

for (const action of ['edit', 'reset']) {
  test(`${action} cancels immediately and ignores a late completion`, { timeout: 3000 }, async () => {
    const old = deferred();
    const fresh = deferred();
    const signals = [];
    const store = createStore({
      onSubmit(_values, { signal }) {
        signals.push(signal);
        // Even a transport that ignores the signal must not overwrite the next attempt.
        return signals.length === 1 ? old.promise : fresh.promise;
      },
    });
    store.setValue('phone', '123');
    const pending = store.submit();
    await tick();
    if (action === 'edit') store.setValue('phone', '456');
    else store.reset();
    assert.equal(signals[0].aborted, true);
    const canceled = await pending;
    assert.equal(canceled.status, 'idle');
    assert.equal(canceled.values.phone, action === 'edit' ? '456' : '');
    assert.equal(canceled.isDirty, action === 'edit');

    const replacement = store.submit();
    await tick();
    assert.equal(signals[1].aborted, false);
    if (action === 'edit') {
      old.reject(new Error('late failure'));
      await tick();
      assert.equal(store.getSnapshot().status, 'submitting');
      assert.equal(store.submit(), replacement);
    }
    fresh.resolve('fresh');
    const latest = await replacement;
    if (action === 'reset') old.resolve('late success');
    await tick();
    assert.equal(store.getSnapshot(), latest);
    assert.equal(latest.result, 'fresh');
    assert.equal(latest.status, 'success');
  });
}
