/** One message per top-level field. Empty messages are ignored. */
export type FieldErrors<T extends object> = Partial<Record<keyof T, string>>;

export interface SubmitContext {
  /** Aborted when a pending submission is superseded by an edit or reset. */
  readonly signal: AbortSignal;
}

export interface FormSyncOptions<T extends object, R = void> {
  readonly initialValues: T;
  /** Synchronous. Return an empty object to allow submission. */
  readonly validate?: (values: Readonly<T>) => FieldErrors<T>;
  readonly onSubmit: (values: Readonly<T>, context: SubmitContext) => R | Promise<R>;
}

type Submission<R> =
  | { readonly status: 'idle' | 'invalid' | 'submitting'; readonly result: undefined; readonly error: undefined }
  | { readonly status: 'success'; readonly result: R; readonly error: undefined }
  | { readonly status: 'error'; readonly result: undefined; readonly error: unknown };

export type FormStatus = Submission<unknown>['status'];

/** The snapshot, values and field errors are shallowly frozen. */
export type FormSnapshot<T extends object, R = void> = Submission<R> & {
  readonly values: Readonly<T>;
  readonly errors: Readonly<FieldErrors<T>>;
  readonly isDirty: boolean;
};

export interface FormSyncStore<T extends object, R = void> {
  readonly getSnapshot: () => FormSnapshot<T, R>;
  /** Always the initial snapshot, also used during client hydration. */
  readonly getServerSnapshot: () => FormSnapshot<T, R>;
  readonly subscribe: (listener: () => void) => () => void;
  readonly setValue: <K extends keyof T>(name: K, value: T[K]) => void;
  readonly setValues: (patch: Partial<T>) => void;
  readonly reset: () => void;
  /**
   * Concurrent calls share a promise. Errors resolve as snapshots. Cancellation
   * resolves to the idle snapshot from the edit or reset that superseded it.
   */
  readonly submit: () => Promise<FormSnapshot<T, R>>;
}

interface Flight<S> {
  readonly controller: AbortController;
  readonly promise: Promise<S>;
  readonly resolve: (snapshot: S) => void;
  settled: boolean;
}

function createFlight<S>(): Flight<S> {
  let resolve!: (snapshot: S) => void;
  const promise = new Promise<S>((done) => {
    resolve = done;
  });
  return { controller: new AbortController(), promise, resolve, settled: false };
}

function shallowEqual<T extends object>(left: T, right: T): boolean {
  const keys = Reflect.ownKeys(left) as (keyof T)[];
  return keys.length === Reflect.ownKeys(right).length && keys.every(
    (key) => Object.prototype.hasOwnProperty.call(right, key) && Object.is(left[key], right[key]),
  );
}

function readErrors<T extends object>(input: FieldErrors<T>): FieldErrors<T> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('validate must return a field error object.');
  }
  if (typeof Reflect.get(input, 'then') === 'function') {
    // Observe accidental async failures without letting a promise count as {}.
    void Promise.resolve(input).catch(() => undefined);
    throw new TypeError('validate must be synchronous.');
  }
  const errors = { ...input };
  for (const key of Reflect.ownKeys(errors) as (keyof T)[]) {
    if (!errors[key]?.trim()) delete errors[key];
  }
  return errors;
}

/**
 * Create one store per logical form. Share the instance between views, including
 * portals or independent React roots. Use a fresh instance per server request.
 */
export function createFormSync<T extends object, R = void>(
  { initialValues, validate, onSubmit }: FormSyncOptions<T, R>,
): FormSyncStore<T, R> {
  type Snapshot = FormSnapshot<T, R>;
  const initial = Object.freeze({
    values: Object.freeze({ ...initialValues }),
    errors: Object.freeze({}),
    status: 'idle' as const,
    isDirty: false,
    result: undefined,
    error: undefined,
  });
  const listeners = new Set<() => void>();
  let current: Snapshot = initial;
  let active: Flight<Snapshot> | undefined;

  function subscribe(listener: () => void) {
    // Each call owns its subscription, even if the same callback is reused.
    const notify = () => listener();
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  }

  function emit() {
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        listener();
      } catch (error) {
        // A broken view must not block other views or strand a pending submit.
        if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
        else console.error(error);
      }
    }
  }

  function replace(next: Snapshot) {
    const previous = active;
    active = undefined;
    current = next;
    // Abort handlers can synchronously read the store or start a new request.
    // Detach the old request and commit the replacement before calling them.
    if (previous && !previous.settled) {
      previous.resolve(next);
      previous.controller.abort();
    }
    if (current === next) emit();
  }

  function change(values: Readonly<T>) {
    if (shallowEqual(current.values, values)) return;
    const isDirty = !shallowEqual(initial.values, values);
    replace(isDirty ? Object.freeze({ ...initial, values: Object.freeze(values), isDirty }) : initial);
  }

  function reset() {
    if (current !== initial || active) replace(initial);
  }

  function finish(task: Flight<Snapshot>, next: Snapshot) {
    if (active !== task) return;
    current = Object.freeze(next);
    task.settled = true;
    task.resolve(current);
    // Keep the promise available through the final synchronous notification.
    // A listener that edits and then submits may already own the next flight.
    emit();
    if (active === task) active = undefined;
  }

  async function run(task: Flight<Snapshot>) {
    const { values, isDirty } = current;
    const base = { ...initial, values, isDirty };
    if (validate) {
      let errors: FieldErrors<T>;
      try {
        errors = readErrors<T>(validate(values));
      } catch (error) {
        finish(task, { ...base, status: 'error', error });
        return;
      }
      if (active !== task) return;
      if (Reflect.ownKeys(errors).length) {
        finish(task, { ...base, status: 'invalid', errors: Object.freeze(errors) });
        return;
      }
    }

    current = Object.freeze({ ...base, status: 'submitting' as const });
    emit();
    // A listener can reset or edit before the submit callback even runs.
    if (active !== task) return;
    let result: R;
    try {
      result = await onSubmit(values, { signal: task.controller.signal });
    } catch (error) {
      finish(task, { ...base, status: 'error', error });
      return;
    }
    finish(task, { ...base, status: 'success', result });
  }

  function submit() {
    if (active) return active.promise;
    const task = createFlight<Snapshot>();
    // Publish the promise before invoking any callback, including validation.
    active = task;
    void run(task);
    return task.promise;
  }

  return {
    getSnapshot: () => current,
    getServerSnapshot: () => initial,
    subscribe,
    setValue: (name, value) => change({ ...current.values, [name]: value }),
    setValues: (patch) => change({ ...current.values, ...patch }),
    reset,
    submit,
  };
}
