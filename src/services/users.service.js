import { all, get, run } from '../db.js';
import * as tasksService from './tasks.service.js';

/* ============================================================================
 * СЕРВИС ПОЛЬЗОВАТЕЛЕЙ.
 *
 * findByEmail вынесен отдельно, чтобы контроллер мог честно ответить 409,
 * а не ловить ошибку от UNIQUE-ограничения.
 * ========================================================================== */

const SELECT = `
  SELECT
    u.id,
    u.name,
    u.email,
    u.created_at AS createdAt,
    (SELECT COUNT(*) FROM tasks t WHERE t.user_id = u.id) AS tasksTotal,
    (SELECT COUNT(*) FROM tasks t WHERE t.user_id = u.id AND t.status = 'done') AS tasksDone
  FROM users u
`;

async function list(options = {}) {
  const limit = Math.min(Number(options.limit) || 20, 100);
  const offset = Number(options.offset) || 0;

  const where = [];
  const params = [];
  if (options.search) {
    where.push('(u.name LIKE ? OR u.email LIKE ?)');
    const pattern = `%${options.search}%`;
    params.push(pattern, pattern);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const items = await all(
    `${SELECT} ${whereSql} ORDER BY u.name LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const { total } = await get(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, params);

  return { items, total, limit, offset };
}

function getById(id) {
  return get(`${SELECT} WHERE u.id = ?`, [id]);
}

/** Пользователь с таким e-mail (кроме exceptId) — нужен для проверки занятости */
function findByEmail(email, exceptId = 0) {
  return get('SELECT id, email FROM users WHERE email = ? AND id != ?', [
    normalizeEmail(email),
    Number(exceptId),
  ]);
}

async function create({ name, email }) {
  const { lastID } = await run('INSERT INTO users (name, email) VALUES (?, ?)', [
    name,
    normalizeEmail(email),
  ]);
  return getById(lastID);
}

/** null — пользователя нет (контроллер ответит 404) */
async function update(id, patch) {
  const current = await getById(id);
  if (!current) return null;

  const next = { ...current, ...patch };

  await run('UPDATE users SET name = ?, email = ? WHERE id = ?', [
    next.name,
    normalizeEmail(next.email),
    id,
  ]);

  return getById(id);
}

/** true — удалили вместе с задачами (ON DELETE CASCADE), false — не нашли */
async function remove(id) {
  const { changes } = await run('DELETE FROM users WHERE id = ?', [id]);
  return changes > 0;
}

/** Переиспользуем сервис задач вместо копирования SQL */
async function tasks(id, options = {}) {
  return tasksService.list({ ...options, userId: id });
}

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

export { list, getById, findByEmail, create, update, remove, tasks };
