# React Form Sync

[Попробовать демо](https://react-form-sync-lab.yanton.chatgpt.site/) · [English](README.md) · [Примеры](https://github.com/AntonRychagov/react-form-sync/tree/main/examples) · [Оставить отзыв](https://github.com/AntonRychagov/react-form-sync/issues/new?template=feedback.yml)

Посетитель вводит телефон в баннере, открывает всплывающее окно и продолжает ввод там. Обе формы видят одинаковые значения, ошибки и результат. Если нажать отправку в обеих формах, пока запрос идёт, обработчик вызовется один раз.

Работает с React 18 и 19, порталами и разными корнями React на одной странице. Общий провайдер не нужен. Состояние хранится в памяти.

## Установка тестовой версии

Скачайте [архив пакета](https://react-form-sync-lab.yanton.chatgpt.site/react-form-sync-0.1.0.tgz) в папку своего React-проекта и выполните команду.

```sh
npm install ./react-form-sync-0.1.0.tgz
```

Для сборки из исходников нужны Node.js 24 и npm. В корне библиотеки выполните `npm ci`, затем `npm run check` и `npm pack`. Так можно получить тот же пакет до выхода в реестр.

## Подключение

```tsx
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { createFormSync, useFormSync } from 'react-form-sync';

export function Callback({ target }: { target: Element }) {
  const [store] = useState(() => createFormSync({
    initialValues: { phone: '' },
    validate: ({ phone }) => phone.trim() ? {} : { phone: 'Введите телефон' },
    async onSubmit(values, { signal }) {
      const response = await fetch('/api/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
        signal,
      });
      if (!response.ok) throw new Error('Ошибка отправки');
      return 'Заявка принята';
    },
  }));

  const form = useFormSync(store);
  const view = (
    <form onSubmit={e => { e.preventDefault(); void form.submit(); }}>
      <label>
        Телефон
        <input type="tel" value={form.values.phone}
          onChange={e => form.setValue('phone', e.currentTarget.value)} />
      </label>
      {form.errors.phone && <p role="alert">{form.errors.phone}</p>}
      <button disabled={form.status === 'submitting'}>Отправить</button>
      {form.status === 'success' && <p role="status">{form.result}</p>}
      {form.status === 'error' && <p role="alert">Повторите попытку</p>}
    </form>
  );
  return <>{view}{createPortal(view, target)}</>;
}
```

Передайте в `target` существующий DOM-элемент вне первой формы. Замените адрес запроса на свой API. Для разных компонентов создайте хранилище один раз и передайте его обеим формам через свойства.

## Поведение

| Метод | Что делает |
| --- | --- |
| `useFormSync(store)` | Возвращает данные, ошибки, статус, признак изменения и методы формы. |
| `useSyncedField(store, 'phone')` | Возвращает `value`, `error` и `setValue`. Изменения других полей сами по себе не вызывают перерисовку этой подписки. |
| `setValue('phone', value)` | Обновляет одно поле. Повтор того же значения ничего не меняет. |
| `setValues(patch)` | Обновляет несколько полей за одно уведомление. |
| `submit()` | Возвращает промис с итоговым состоянием. Параллельные вызовы используют один промис. |
| `reset()` | Возвращает исходные значения, отменяет текущую отправку и очищает результат. |
| `getSnapshot()` и `subscribe(listener)` | Чтение и подписка вне React. Вызовите возвращённую функцию для отписки. |

Начальный статус — `idle`. При отправке синхронный `validate` возвращает объект ошибок или `{}`. Непустые сообщения дают статус `invalid`, обработчик не запускается. Во время запроса статус меняется на `submitting`. После ответа проверьте `status`. При `success` результат доступен в `result`, при `error` причина находится в `error`. Исключения и отклонённые промисы обработчика попадают в состояние формы.

Изменение данных очищает предыдущие ошибки и результат. Если запрос ещё идёт, его `AbortSignal` отменяется, старый промис возвращает новое состояние `idle`, а поздний ответ игнорируется. На сервере операция могла уже выполниться. Для критичных действий предусмотрите защиту от повторов в API.

Хранилище сравнивает поля верхнего уровня по `Object.is`. Вложенные объекты заменяйте целиком. `isDirty` сравнивает текущие данные с исходными даже после успешного ответа. Для SSR создавайте новое хранилище на каждый запрос. `getServerSnapshot()` отдаёт исходное состояние при гидратации. Импорт `react-form-sync/core` работает без загрузки React.

## Проверка и демо

- `npm test` собирает пакет и проверяет типы, хранилище, порталы, независимые корни и гидратацию.
- `npm run demo` запускает локальную страницу. Для отдельного HTML используйте `npm run demo:build`.
- `npm run check` дополнительно проверяет установку архива, ESM, CommonJS и типы из обеих точек входа.

Готовые примеры с [порталом](https://github.com/AntonRychagov/react-form-sync/blob/main/examples/phone-portal.tsx) и [React Hook Form](https://github.com/AntonRychagov/react-form-sync/blob/main/examples/react-hook-form.tsx). Данные тестовой формы остаются в браузере. В размещённой версии можно отдельно отправить оценку. Текст отзыва копируется или скачивается локально.

Автор — [Антон Рычагов](https://github.com/AntonRychagov). [Лицензия MIT](LICENSE).
