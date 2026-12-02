import fs from 'node:fs';
import path from 'node:path';
import sqlite3 from 'sqlite3';

/* ============================================================================
 * Подключение к SQLite и схема таблиц.
 *
 * Единственный файл, который знает про драйвер. Сервисы получают готовые
 * функции run/get/all — если заменить SQLite на Postgres, меняется только он.
 * ========================================================================== */

// В ESM нет __dirname — есть import.meta.dirname (Node 20.11+).
const DB_FILE = process.env.DB_FILE || path.join(import.meta.dirname, '..', 'data', 'app.db');

if (DB_FILE !== ':memory:') {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

const db = new sqlite3.Database(DB_FILE);
db.run('PRAGMA foreign_keys = ON');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  email      TEXT    NOT NULL UNIQUE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  status      TEXT    NOT NULL DEFAULT 'todo',
  priority    INTEGER NOT NULL DEFAULT 3,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
`;

/** INSERT/UPDATE/DELETE -> { lastID, changes } */
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onDone(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

/** Несколько инструкций сразу — нужно только для схемы */
function exec(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => (err ? reject(err) : resolve()));
  });
}

/** Одна строка или null */
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row ?? null)));
  });
}

/** Массив строк */
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
  });
}

/** Таблицы + демо-данные. Вызывается один раз при старте сервера. */
async function initDb() {
  await exec(SCHEMA);

  const { total } = await get('SELECT COUNT(*) AS total FROM users');
  if (total > 0) return;

  const users = [
    ['Анна Петрова', 'anna@example.com'],
    ['Иван Соколов', 'ivan@example.com'],
    ['Мария Ким', 'maria@example.com'],
  ];
  for (const [name, email] of users) {
    await run('INSERT INTO users (name, email) VALUES (?, ?)', [name, email]);
  }

  const tasks = [
    ['Сверстать главную страницу', 'Адаптив, тёмная тема', 'in_progress', 4, 1],
    ['Подключить авторизацию', 'JWT + refresh-токены', 'todo', 5, 1],
    ['Починить баг с сортировкой', 'Падает при пустом списке', 'done', 3, 2],
    ['Написать документацию API', 'OpenAPI 3.1', 'todo', 2, 2],
  ];
  for (const [title, description, status, priority, userId] of tasks) {
    await run(
      'INSERT INTO tasks (title, description, status, priority, user_id) VALUES (?, ?, ?, ?, ?)',
      [title, description, status, priority, userId]
    );
  }
}

export { db, run, exec, get, all, initDb, DB_FILE };
