import { all, get, run } from '../db.js';

/* ============================================================================
 * СЕРВИС ЗАДАЧ — здесь живёт SQL и правила фичи.
 *
 * Сервис ничего не знает про req/res и про HTTP-коды: он возвращает данные
 * или null, а как на это ответить, решает контроллер.
 * ========================================================================== */

const SELECT = `
  SELECT
    t.id,
    t.title,
    t.description,
    t.status,
    t.priority,
    t.user_id    AS userId,
    t.created_at AS createdAt,
    t.updated_at AS updatedAt,
    u.name       AS userName
  FROM tasks t
  JOIN users u ON u.id = t.user_id
`;

// Сортировать можно только по этому списку — то, что пришло от клиента,
// в SQL не подставляется.
const SORTABLE = {
  createdAt: 't.created_at',
  updatedAt: 't.updated_at',
  title: 't.title',
  status: 't.status',
  priority: 't.priority',
};

async function list(options = {}) {
  const limit = Math.min(Number(options.limit) || 20, 100);
  const offset = Number(options.offset) || 0;

  const where = [];
  const params = [];

  if (options.status) {
    where.push('t.status = ?');
    params.push(options.status);
  }
  if (options.userId) {
    where.push('t.user_id = ?');
    params.push(Number(options.userId));
  }
  if (options.search) {
    where.push('(t.title LIKE ? OR t.description LIKE ?)');
    const pattern = `%${options.search}%`;
    params.push(pattern, pattern);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderSql = `ORDER BY ${SORTABLE[options.sort] || SORTABLE.createdAt} ${
    options.order === 'asc' ? 'ASC' : 'DESC'
  }`;

  const items = await all(
    `${SELECT} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const { total } = await get(`SELECT COUNT(*) AS total FROM tasks t ${whereSql}`, params);

  return { items, total, limit, offset };
}

function getById(id) {
  return get(`${SELECT} WHERE t.id = ?`, [id]);
}

/** null — исполнителя с таким userId не существует (контроллер ответит 400) */
async function create({ title, description = '', status = 'todo', priority = 3, userId }) {
  const user = await get('SELECT id FROM users WHERE id = ?', [userId]);
  if (!user) return null;

  const { lastID } = await run(
    'INSERT INTO tasks (title, description, status, priority, user_id) VALUES (?, ?, ?, ?, ?)',
    [title, description, status, priority, userId]
  );

  return getById(lastID);
}

/** null — задачи нет (контроллер ответит 404) */
async function update(id, patch) {
  const current = await getById(id);
  if (!current) return null;

  // Обновляем только те поля, которые реально пришли.
  const next = { ...current, ...patch };

  await run(
    `UPDATE tasks
        SET title = ?, description = ?, status = ?, priority = ?, user_id = ?,
            updated_at = datetime('now')
      WHERE id = ?`,
    [next.title, next.description, next.status, next.priority, next.userId, id]
  );

  return getById(id);
}

/** true — удалили, false — такой задачи не было */
async function remove(id) {
  const { changes } = await run('DELETE FROM tasks WHERE id = ?', [id]);
  return changes > 0;
}

export { list, getById, create, update, remove };
