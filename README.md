# Монолит → слои: Express + SQLite3 + public

Минимальный пример того, **как разбить один `server.js` на слои**:

```
routes  →  controllers  →  services  →  db
   ↑            ↑              ↑         ↑
карта URL   HTTP-перевод   SQL и правила  подключение
```

В проекте намеренно **нет** валидаторов, класса ошибок и middleware для ошибок.
Поэтому он такой маленький: только три слоя, сервер и фронтенд.

Всё на **ES-модулях** (`"type": "module"` в `package.json`): `import`/`export`,
относительные пути с расширением `.js`, `import.meta.dirname` вместо `__dirname`.
Требуется Node ≥ 20.11.

## Запуск

```bash
npm install
npm start      # http://localhost:3000 — при первом запуске создаст data/app.db и демо-данные
npm run dev    # то же, но с автоперезапуском
npm run mono   # http://localhost:3100 — «как было»: монолит одним файлом, для сравнения
```

## Структура

```
server.js                        главный файл: БД → Express → static(public) → /api
src/db.js                        подключение к SQLite, схема таблиц, демо-данные
src/routes/
  index.js                       «оглавление» API: /health, /tasks, /users
  tasks.routes.js                карта URL фичи «задачи»
  users.routes.js                карта URL фичи «пользователи»
src/controllers/
  tasks.controller.js            req/res ↔ сервис ↔ код ответа
  users.controller.js
src/services/
  tasks.service.js               SQL и правила задач
  users.service.js               SQL и правила пользователей
public/                          фронтенд
  index.html                     подключает app.js как <script type="module">
  api.js                         модуль работы с API: export { api }
  app.js                         import { api } from './api.js'
  styles.css
legacy/server.monolith.cjs       «как было» — то же API в одном файле (CommonJS)
```

Как выглядит связывание слоёв в ESM:

```js
// src/routes/index.js
import { Router } from 'express';
import tasksRoutes from './tasks.routes.js';

// src/controllers/tasks.controller.js
import * as tasksService from '../services/tasks.service.js';

// src/services/users.service.js — сервис использует другой сервис
import * as tasksService from './tasks.service.js';
```

## Правила слоёв

1. **Роут** — это только `метод + путь + метод контроллера`. Ни строчки логики.
2. **Контроллер** работает с `req`/`res`: взял параметры, вызвал сервис, выбрал код
   ответа (`201`, `404`, `409`). SQL здесь не пишут.
3. **Сервис** — SQL и правила. Он не знает про `req`, `res` и HTTP-коды:
   просто возвращает данные, `null` (не нашли) или `false` (не удалили).
   Поэтому его можно вызвать из теста или из скрипта без запуска сервера.
4. **`db.js`** — единственный файл, который знает про драйвер. Заменить SQLite на
   Postgres — правка одного файла.
5. Контроллеры объявлены как `async` без `try/catch`: **Express 5** сам передаёт
   ошибки из async-обработчиков в свой обработчик. Поэтому ошибку от БД вы увидите
   как обычный `500`, а не как «висящий» запрос.

## API

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/api/health` | проверка живости |
| GET | `/api/tasks` | список: `?status=&userId=&search=&sort=&order=&limit=&offset=` |
| POST | `/api/tasks` | создать задачу |
| GET | `/api/tasks/:id` | одна задача |
| PATCH | `/api/tasks/:id` | частичное обновление |
| DELETE | `/api/tasks/:id` | удалить задачу |
| GET | `/api/users` | список: `?search=&limit=&offset=` |
| POST | `/api/users` | создать пользователя (409, если e-mail занят) |
| GET | `/api/users/:id` | один пользователь + счётчики его задач |
| GET | `/api/users/:id/tasks` | задачи пользователя |
| PATCH | `/api/users/:id` | обновить |
| DELETE | `/api/users/:id` | удалить (задачи уходят каскадом) |

```bash
curl localhost:3000/api/tasks?status=todo
curl -X POST localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title":"Проверить слои","userId":1,"priority":4}'
curl -X DELETE localhost:3000/api/users/3
```

Фронтенд в `public/` открывается по тому же адресу: статистика, вкладки «Задачи»
и «Пользователи», поиск, фильтры, сортировка, модальные окна создания/правки,
смена статуса прямо в списке.

## Куда расти

- добавить `middleware/validate.js`, когда правил станет много (сейчас валидации нет
  намеренно: невалидный статус задачи просто сохранится в БД);
- вернуть класс `ApiError` + один `errorHandler`, если понадобятся свои форматы ошибок;
- заменить `node-sqlite3` на `better-sqlite3` или PostgreSQL — правится только `src/db.js`.
