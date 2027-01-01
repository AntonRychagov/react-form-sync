export const copy = {
  ru: {
    code: 'Пример кода',
    feedback: 'Обратная связь',
    heading: 'Две формы.',
    emphasis: 'Одно состояние.',
    subtitle: 'Измените данные в любой форме. Вторая сразу повторит изменения.',
    main: 'На странице',
    portal: 'В портале',
    name: 'Имя',
    email: 'Электронная почта',
    enterName: 'Введите имя',
    enterEmail: 'Введите почту в формате name@example.com',
    submit: 'Отправить',
    pending: 'Отправляем…',
    retry: 'Повторить',
    success: 'Готово',
    repeat: 'Отправить ещё раз',
    reset: 'Сбросить',
    failure: 'Сбой на один запрос',
    local: 'Отправка имитируется в браузере. Данные обеих форм остаются у вас.',
    requests: 'Запросы',
    status: {
      idle: 'Синхронизировано',
      submitting: 'Один запрос на две формы',
      success: 'Заявка обработана',
      invalid: 'Проверьте поля',
      error: 'Сбой сервера. Попробуйте ещё раз.',
    },
    sourceHeading: 'Как это работает',
    sourceIntro: 'Создайте общее хранилище и подключите обе формы через хук useFormSync.',
    sourceNote: 'Компонент принимает DOM-элемент portal, в котором появится вторая форма.',
    package: 'Пакет npm',
    source: 'Исходники',
    install: 'Скачайте пакет в папку проекта и выполните команду',
    copy: 'Скопировать',
    copied: 'Скопировано',
    manual: 'Скопируйте текст вручную',
    save: 'Скачать .md',
    reviewHeading: 'Как прошёл тест?',
    draft: 'Черновик отзыва',
    notes: 'Что вы проверили и что получилось?',
    placeholder: 'Например, я включил сбой и попробовал отправить заявку повторно…',
    privacy: 'Не добавляйте личные данные. Черновик содержит только ваш текст и версию библиотеки.',
    viewCode: 'Код на GitHub',
    action: 'Скопируйте текст и вставьте его в публичную форму на GitHub. Черновик не передаётся автоматически.',
    openIssue: 'Открыть форму отзыва',
    vote: 'Получилось синхронизировать формы?',
    voting: 'Отправляем ответ…',
    notice: 'Нажмите на вариант, чтобы отправить автору только свой выбор. Данные форм и текст отзыва в опрос не попадают.',
    yes: 'Да',
    partly: 'Частично',
    no: 'Нет',
    received: 'Спасибо! Ответ записан.',
    voteFailed: 'Не удалось отправить ответ. Выберите вариант ещё раз.',
    message: 'Отзыв',
    language: 'Язык',
    navigation: 'Навигация',
    top: 'К началу',
  },
  en: {
    code: 'Code example',
    feedback: 'Feedback',
    heading: 'Two forms.',
    emphasis: 'One shared state.',
    subtitle: 'Edit either form and watch the other update instantly.',
    main: 'On the page',
    portal: 'In a portal',
    name: 'Name',
    email: 'Email',
    enterName: 'Enter a name',
    enterEmail: 'Use an email like name@example.com',
    submit: 'Submit',
    pending: 'Submitting…',
    retry: 'Try again',
    success: 'Done',
    repeat: 'Submit again',
    reset: 'Reset',
    failure: 'Fail one request',
    local: 'Requests are simulated. The data in both forms stays in your browser.',
    requests: 'Requests',
    status: {
      idle: 'In sync',
      submitting: 'One request for both forms',
      success: 'Submission complete',
      invalid: 'Check the fields',
      error: 'Server error. Try again.',
    },
    sourceHeading: 'How it works',
    sourceIntro: 'Create a shared store and connect both forms with the useFormSync hook.',
    sourceNote: 'Pass a DOM element as the portal prop to mount the second form there.',
    package: 'npm package',
    source: 'Source code',
    install: 'Download the package into your project folder and run',
    copy: 'Copy',
    copied: 'Copied',
    manual: 'Copy the text manually',
    save: 'Save .md',
    reviewHeading: 'How did it go?',
    draft: 'Feedback draft',
    notes: 'What did you try and what happened?',
    placeholder: 'For example, I simulated a server error and tried submitting again…',
    privacy: 'Leave out personal data. The draft includes only your comments and the library version.',
    viewCode: 'View on GitHub',
    action: 'Copy your draft and paste it into a public GitHub issue. The draft stays in your browser until you share it.',
    openIssue: 'Open feedback form',
    vote: 'Did the forms stay in sync?',
    voting: 'Sending response…',
    notice: 'Click an option to send only your choice to the author. This poll excludes form data and comments.',
    yes: 'Yes',
    partly: 'Partly',
    no: 'No',
    received: 'Thank you! Your response was recorded.',
    voteFailed: 'Your response could not be sent. Choose an option to retry.',
    message: 'Feedback',
    language: 'Language',
    navigation: 'Navigation',
    top: 'Back to top',
  },
};

export type Language = keyof typeof copy;
export type Labels = (typeof copy)[Language];

export const example = (labels: Labels) => `import { useState } from 'react';
import { createPortal } from 'react-dom';
import { createFormSync, useFormSync } from 'react-form-sync';

export function Contact({ portal }: { portal: Element }) {
  const [store] = useState(() => createFormSync({
    initialValues: { name: '' },
    validate: ({ name }) => name.trim() ? {} : { name: '${labels.enterName}' },
    onSubmit: async ({ name }) => name.trim(),
  }));

  const { values, errors, setValue, submit, status } = useFormSync(store);
  const form = (
    <form onSubmit={event => { event.preventDefault(); void submit(); }}>
      <input aria-label="${labels.name}" value={values.name}
        onChange={event => setValue('name', event.target.value)} />
      {errors.name && <span role="alert">{errors.name}</span>}
      <button disabled={status === 'submitting'}>${labels.submit}</button>
      {status === 'success' && <span>${labels.success}</span>}
    </form>
  );

  return <>{form}{createPortal(form, portal)}</>;
}`;
