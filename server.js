import path from 'node:path';
import express from 'express';

import { initDb, DB_FILE } from './src/db.js';
import routes from './src/routes/index.js';

/**
 * ГЛАВНЫЙ ФАЙЛ СЕРВЕРА.
 *
 * Всё, что он делает: подключить БД, собрать Express, раздать фронтенд
 * из public/ и подключить API. Ни одного req, res или SQL.
 *
 * Express 5 сам передаёт ошибки из async-обработчиков в свой обработчик,
 * поэтому try/catch в контроллерах не нужен.
 */

const PORT = process.env.PORT || 3000;

async function start() {
  await initDb(); // таблицы + демо-данные при первом запуске

  const app = express();

  app.use(express.json());

  // Фронтенд: обычные статические файлы из /public
  app.use(express.static(path.join(import.meta.dirname, 'public')));

  // API
  app.use('/api', routes);

  app.listen(PORT, () => {
    console.log(`Сервер: http://localhost:${PORT}`);
    console.log(`База:   ${DB_FILE}`);
  });
}

start();
