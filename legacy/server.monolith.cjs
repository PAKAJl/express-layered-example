'use strict';

/* ============================================================================
 * «КАК БЫЛО»: монолит на 150 строк.
 *
 * Этот файл специально оставлен в проекте как точка отсчёта.
 * Здесь в одном месте перемешаны: подключение к БД, схема, SQL, валидация,
 * бизнес-правила, роутинг и формат ошибок. Добавить фичу — риск сломать всё,
 * протестировать кусок отдельно — нельзя.
 *
 * Сравните с версией после рефакторинга (server.js + src/**):
 *   роуты     -> src/routes/**
 *   обработчики -> src/controllers/**
 *   SQL и правила -> src/services/**
 *   схема БД  -> src/db/**
 *   валидация -> src/validators/** + src/middleware/validate.js
 *   формат ошибок -> src/middleware/errorHandler.js
 *
 * Запуск: npm run mono  (использует отдельную БД data/monolith.db)
 * ========================================================================== */

const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const sqlite3 = require('sqlite3');

const PORT = 3100;
const DB_FILE = path.join(__dirname, '..', 'data', 'monolith.db');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const app = express();
app.use(express.json());

const db = new sqlite3.Database(DB_FILE);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo',
    priority INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const run = (sql, params = []) => new Promise((res, rej) => db.run(sql, params, function (e) { e ? rej(e) : res(this); }));
const get = (sql, params = []) => new Promise((res, rej) => db.get(sql, params, (e, r) => (e ? rej(e) : res(r))));
const all = (sql, params = []) => new Promise((res, rej) => db.all(sql, params, (e, r) => (e ? rej(e) : res(r))));

// --- задачи: список ---
app.get('/api/tasks', async (req, res) => {
  try {
    const { status, userId, limit = 20, offset = 0 } = req.query;
    const where = [];
    const params = [];
    if (status) { where.push('t.status = ?'); params.push(status); }
    if (userId) { where.push('t.user_id = ?'); params.push(userId); }
    const sql = `
      SELECT t.*, u.name AS userName FROM tasks t JOIN users u ON u.id = t.user_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY t.created_at DESC LIMIT ? OFFSET ?`;
    res.json({ items: await all(sql, [...params, Number(limit), Number(offset)]) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- задачи: создание (валидация прямо тут) ---
app.post('/api/tasks', async (req, res) => {
  try {
    const { title, description = '', status = 'todo', priority = 3, userId } = req.body;
    if (!title || title.length < 3) return res.status(422).json({ error: 'title: минимум 3 символа' });
    if (!userId) return res.status(422).json({ error: 'userId: обязательное поле' });
    const user = await get('SELECT id FROM users WHERE id = ?', [userId]);
    if (!user) return res.status(422).json({ error: 'пользователь не существует' });
    const result = await run(
      'INSERT INTO tasks (title, description, status, priority, user_id) VALUES (?, ?, ?, ?, ?)',
      [title, description, status, priority, userId]
    );
    const task = await get('SELECT * FROM tasks WHERE id = ?', [result.lastID]);
    res.status(201).json(task);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- задачи: один / обновление / удаление ---
app.get('/api/tasks/:id', async (req, res) => {
  const task = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!task) return res.status(404).json({ error: 'нет задачи' });
  res.json(task);
});

app.patch('/api/tasks/:id', async (req, res) => {
  try {
    const task = await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'нет задачи' });
    const next = { ...task, ...req.body };
    if (next.status && !['todo', 'in_progress', 'done'].includes(next.status))
      return res.status(400).json({ error: 'плохой статус' });
    await run(
      `UPDATE tasks SET title=?, description=?, status=?, priority=?, user_id=?, updated_at=datetime('now') WHERE id=?`,
      [next.title, next.description, next.status, next.priority, next.user_id, req.params.id]
    );
    res.json(await get('SELECT * FROM tasks WHERE id = ?', [req.params.id]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/tasks/:id', async (req, res) => {
  const result = await run('DELETE FROM tasks WHERE id = ?', [req.params.id]);
  if (!result.changes) return res.status(404).json({ error: 'нет задачи' });
  res.status(204).end();
});

// --- пользователи ---
app.get('/api/users', async (req, res) => {
  res.json({ items: await all('SELECT * FROM users ORDER BY name') });
});

app.post('/api/users', async (req, res) => {
  try {
    const { name, email } = req.body;
    if (!name || !email) return res.status(422).json({ error: 'name и email обязательны' });
    const exists = await get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (exists) return res.status(409).json({ error: 'e-mail занят' });
    const result = await run('INSERT INTO users (name, email) VALUES (?, ?)', [name, email.toLowerCase()]);
    res.status(201).json(await get('SELECT * FROM users WHERE id = ?', [result.lastID]));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- статистика ---
app.get('/api/stats', async (req, res) => {
  const byStatus = await all('SELECT status, COUNT(*) AS count FROM tasks GROUP BY status');
  const { total } = await get('SELECT COUNT(*) AS total FROM tasks');
  res.json({ tasks: { total, byStatus } });
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// --- статика ---
app.use(express.static(path.join(__dirname, '..', 'public')));

// --- ошибки ---
app.use((req, res) => res.status(404).json({ error: 'маршрут не найден' }));
app.use((err, req, res, next) => res.status(500).json({ error: err.message }));

app.listen(PORT, () => console.log(`[монолит] http://localhost:${PORT}`));
