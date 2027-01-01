import { StrictMode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createFormSync, useFormSync, type FieldErrors, type FormSyncStore } from '../src/index';
import { copy, example, type Labels, type Language } from './content';
import './styles.css';

const hosted = Boolean(document.querySelector('meta[name="feedback-api"]'));
const repository = 'https://github.com/AntonRychagov/react-form-sync';
const installCommand = 'npm install ./react-form-sync-0.1.0.tgz';

const icons = {
  window: <><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M6.5 6.5h.2M9.5 6.5h.2"/></>,
  portal: <><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16a3 3 0 0 1-2-2.8V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 2M8 12h13"/></>,
  reset: <path d="M3 11a9 9 0 1 1 2.4 7.1M3 4v7h7"/>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2.4"/><path d="M4.5 15.5q-1-.5-1-2V6a3 3 0 0 1 3-3H14q1.5 0 2 1.5"/></>,
  save: <><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></>,
  sync: <path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4"/>,
  check: <path d="m5 12 4.5 4.5L19 7"/>,
  done: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  error: <><circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3v.1"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
  wait: <path d="M21 12a9 9 0 1 1-9-9"/>,
  code: <path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>,
};

function Icon({name, size = 18}: {name: keyof typeof icons; size?: number}) {
  return (
    <svg width={size} height={size} className={`icon icon-${name}`} aria-hidden="true"
      viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
}

function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="4.25">
        <rect x="3.5" y="4.5" width="19" height="19" rx="5.5"/>
        <rect x="13.5" y="12.5" width="19" height="19" rx="5.5"/>
      </svg>
      React Form Sync
    </span>
  );
}

type Contact = { name: string; email: string };
type FormProps = {
  id: 'main' | 'portal';
  store: FormSyncStore<Contact>;
  labels: Labels;
  pulse: (from: FormProps['id']) => void;
};

function ContactForm({ id, store, labels, pulse }: FormProps) {
  const { values, errors, status, setValue, submit } = useFormSync(store);
  const pending = status === 'submitting';
  const success = status === 'success';
  const text = pending ? labels.pending : success ? labels.repeat : status === 'error' ? labels.retry : labels.submit;

  return (
    <form className="contact" autoComplete="off" noValidate aria-labelledby={`${id}-heading`}
      onSubmit={event => {
        event.preventDefault();
        pulse(id);
        void submit();
      }}>
      <div className="contact-title">
        <Icon name={id === 'main' ? 'window' : 'portal'} size={22}/>
        <h2 id={`${id}-heading`}>{labels[id]}</h2>
        <code>#{id === 'main' ? 'root' : 'portal'}</code>
      </div>
      {(['name', 'email'] as const).map(field => {
        const input = `${id}-${field}`;
        return (
          <div className="field" key={field}>
            <label htmlFor={input}>{labels[field]}</label>
            <input id={input} name={field} value={values[field]} required maxLength={field === 'name' ? 100 : 254}
              type={field === 'email' ? 'email' : 'text'} autoComplete="off" spellCheck={false}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? `${input}-error` : undefined}
              onChange={event => {
                setValue(field, event.target.value);
                pulse(id);
              }}/>
            {errors[field] && <span className="field-error" id={`${input}-error`}>
              {field === 'name' ? labels.enterName : labels.enterEmail}
            </span>}
          </div>
        );
      })}
      <button className="button primary submit" disabled={pending}>
        {pending ? <Icon name="wait"/> : success ? <Icon name="check"/> : null}
        {text}
      </button>
    </form>
  );
}

function mockRequest(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new Error('Cancelled'));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, 1250);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}

function Playground({ labels }: { labels: Labels }) {
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [requests, setRequests] = useState(0);
  const [effect, setEffect] = useState({ from: 'main', version: 0 });
  const [failNext, setFailNext] = useState(false);
  const failRef = useRef(false);

  function armFailure(value: boolean) {
    failRef.current = value;
    setFailNext(value);
  }

  const [store] = useState(() => createFormSync<Contact>({
    initialValues: { name: 'Alex', email: 'alex@example.com' },
    validate({ name, email }) {
      const errors: FieldErrors<Contact> = {};
      if (!name.trim()) errors.name = 'required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'format';
      return errors;
    },
    async onSubmit(_, { signal }) {
      const shouldFail = failRef.current;
      armFailure(false);
      setRequests(value => value + 1);
      await mockRequest(signal);
      if (shouldFail) throw new Error('Simulated server error');
    },
  }));
  const { status, reset } = useFormSync(store);
  const warn = status === 'error' || status === 'invalid';

  function pulse(from: FormProps['id']) {
    setEffect(previous => ({ from, version: previous.version + 1 }));
  }

  function restart() {
    reset();
    setRequests(0);
    armFailure(false);
    pulse('main');
  }

  return (
    <>
      <div className="playground">
        <div className="stage">
          <ContactForm id="main" store={store} labels={labels} pulse={pulse}/>
          <div className="bridge" aria-hidden="true">
            <div className="wire">
              <span className="bead" key={effect.version} data-from={effect.from}/>
            </div>
            <span className="hub" data-busy={status === 'submitting'}>
              <Icon name="sync" size={27}/>
            </span>
          </div>
          <div id="portal" ref={setPortal}/>
          {portal && createPortal(<ContactForm id="portal" store={store} labels={labels} pulse={pulse}/>, portal)}
        </div>
        <div className="toolbar">
          <div className="metrics" role="status" aria-atomic="true">
            <span className={warn ? 'status warning' : 'status'}>
              <Icon name={warn ? 'error' : status === 'submitting' ? 'wait' : 'done'} size={18}/>
              {labels.status[status]}
            </span>
            <span className="requests">{labels.requests} <b>{requests}</b></span>
          </div>
          <div className="controls">
            <button type="button" className="toggle" role="switch" aria-checked={failNext}
              onClick={() => armFailure(!failNext)} disabled={status === 'submitting'}>
              <span className="switch" aria-hidden="true"/>
              {labels.failure}
            </button>
            <button type="button" className="button secondary reset" onClick={restart}>
              <Icon name="reset" size={16}/> {labels.reset}
            </button>
          </div>
        </div>
      </div>
      <p className="local"><Icon name="lock" size={15}/>{labels.local}</p>
    </>
  );
}

function CopyButton({ value, labels }: { value: string; labels: Labels }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timeout);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setManual(false);
    } catch {
      const buffer = document.createElement('textarea');
      buffer.value = value;
      buffer.setAttribute('readonly', '');
      buffer.style.cssText = 'position:fixed;top:0;left:-100vw;';
      const active = document.activeElement;
      document.body.append(buffer);
      buffer.select();
      let done = false;
      try {
        done = document.execCommand('copy');
      } catch {
        // Sandboxed previews may forbid both clipboard APIs.
      } finally {
        buffer.remove();
        if (active instanceof HTMLElement) active.focus({preventScroll: true});
      }
      setCopied(done);
      setManual(!done);
    }
  }

  return (
    <>
      <button type="button" className="button clipboard" onClick={handleCopy} disabled={!value}>
        <Icon name={copied ? 'check' : 'copy'} size={16}/>
        <span aria-live="polite">{copied ? labels.copied : labels.copy}</span>
      </button>
      {manual && value && <label className="manual">{labels.manual}
        <textarea readOnly value={value} onFocus={event => event.currentTarget.select()}/>
      </label>}
    </>
  );
}

function Source({ labels }: { labels: Labels }) {
  const value = example(labels);
  const tokens = value.split(/('[^']*'|"[^"]*"|\b(?:import|from|export|function|const|async|return|void|useState|useFormSync|createFormSync|createPortal)\b)/g);
  return (
    <section className="section" id="code" aria-labelledby="code-title">
      <h2 id="code-title">{labels.sourceHeading}</h2>
      <p className="intro">
        {labels.sourceIntro}{' '}
        <a className="project-link" href={repository} target="_blank" rel="noopener noreferrer">{labels.viewCode}</a>
      </p>
      {hosted && (
        <div className="downloads">
          <div className="assets">
            <a className="button secondary" href="/react-form-sync-0.1.0.tgz" download>
              <Icon name="save" size={17}/>{labels.package} <code>.tgz</code>
            </a>
            <a className="button secondary" href="/react-form-sync-src.zip" download>
              <Icon name="save" size={17}/>{labels.source} <code>.zip</code>
            </a>
          </div>
          <p className="note">{labels.install}</p>
          <div className="command"><code>{installCommand}</code><CopyButton labels={labels} value={installCommand}/></div>
        </div>
      )}
      <div className="source">
        <div className="file">
          <span><Icon name="code"/>Contact.tsx</span>
          <CopyButton value={value} labels={labels} key={labels.copy}/>
        </div>
        <pre tabIndex={0} aria-label={labels.code}><code>
          {tokens.map((part, index) => {
            if (index % 2 === 0) return part;
            const kind = /^['"]/.test(part) ? 'literal' : /^(use|create)/.test(part) ? 'api' : 'keyword';
            return <span key={index} className={kind}>{part}</span>;
          })}
        </code></pre>
      </div>
      <p className="note">{labels.sourceNote}</p>
    </section>
  );
}

function Vote({ labels }: { labels: Labels }) {
  const [phase, setPhase] = useState<'idle' | 'pending' | 'sent' | 'failed'>('idle');

  async function send(answer: 'yes' | 'partly' | 'no') {
    if (phase === 'sent' || phase === 'pending') return;
    setPhase('pending');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
        signal: controller.signal,
      });
      setPhase(response.ok ? 'sent' : 'failed');
    } catch {
      setPhase('failed');
    } finally {
      window.clearTimeout(timeout);
    }
  }

  return (
    <div className="vote" role="group" aria-labelledby="question">
      <h3 id="question">{labels.vote}</h3>
      {phase !== 'sent' && <>
        <p className="note" id="vote-notice">{labels.notice}</p>
        <div className="vote-actions">
          {(['yes', 'partly', 'no'] as const).map(answer => (
            <button type="button" className="button secondary" key={answer} data-answer={answer}
              disabled={phase === 'pending'} aria-describedby="vote-notice"
              onClick={() => void send(answer)}>
              {labels[answer]}
            </button>
          ))}
        </div>
      </>}
      {phase === 'pending' && <p role="status">{labels.voting}</p>}
      {phase === 'sent' && <p role="status">{labels.received}</p>}
      {phase === 'failed' && <p role="alert">{labels.voteFailed}</p>}
    </div>
  );
}

function Feedback({ labels }: { labels: Labels }) {
  const [message, setMessage] = useState('');
  const report = message.trim() ? `# React Form Sync v0.1.0 — ${labels.message}\n\n${message.trim()}\n` : '';

  function download() {
    const url = URL.createObjectURL(new Blob([report], { type: 'text/markdown;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'react-form-sync-feedback.md';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <section className="section feedback" id="feedback" aria-labelledby="feedback-title">
      <div>
        <h2 id="feedback-title">{labels.reviewHeading}</h2>
        {hosted && <Vote labels={labels}/>}
      </div>
      <div className="draft" role="group" aria-label={labels.draft}>
        <label htmlFor="feedback-text">{labels.notes}</label>
        <textarea id="feedback-text" rows={4} maxLength={4000} value={message} placeholder={labels.placeholder}
          onChange={event => setMessage(event.target.value)} aria-describedby="privacy"/>
        <p id="privacy" className="note">{labels.privacy}</p>
        <div className="draft-actions">
          <CopyButton key={report} value={report} labels={labels}/>
          <button type="button" className="button secondary" onClick={download} disabled={!report}>
            <Icon name="save" size={17}/>{labels.save}
          </button>
        </div>
        <p className="note">
          {labels.action}{' '}
          <a className="project-link" href={repository + '/issues/new?template=feedback.yml'}
            target="_blank" rel="noopener noreferrer">{labels.openIssue}</a>
        </p>
      </div>
    </section>
  );
}

function App() {
  const [language, setLanguage] = useState<Language>('ru');
  const labels = copy[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `React Form Sync · ${labels.heading} ${labels.emphasis}`;
  }, [language, labels]);

  return (
    <>
      <header id="top">
        <div className="wrap header-inner">
          <Brand/>
          <nav aria-label={labels.navigation}>
            <a href="#code">{labels.code}</a>
            <a href="#feedback">{labels.feedback}</a>
          </nav>
          <div className="languages" role="group" aria-label={labels.language}>
            {(['ru', 'en'] as const).map(locale => (
              <button type="button" key={locale} aria-pressed={language === locale}
                onClick={() => setLanguage(locale)} lang={locale}>
                {locale.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="hero">
          <h1>{labels.heading} <span>{labels.emphasis}</span></h1>
          <p>{labels.subtitle}</p>
        </div>
        <Playground labels={labels}/>
        <Source labels={labels}/>
        <Feedback labels={labels}/>
      </main>
      <footer className="wrap"><span>React Form Sync <code>v0.1.0</code></span><a href="#top">{labels.top}</a></footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
