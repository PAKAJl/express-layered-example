import * as tasksService from '../services/tasks.service.js';

/* ============================================================================
 * КОНТРОЛЛЕР ЗАДАЧ.
 *
 * Только «перевод» HTTP: разобрать req → вызвать сервис → выбрать код ответа.
 * Никакого SQL и никаких правил — это в сервисе.
 * ========================================================================== */

// GET /api/tasks?status=&userId=&search=&sort=&order=&limit=&offset=
async function list(req, res) {
  res.json(await tasksService.list(req.query));
}

// GET /api/tasks/:id
async function getById(req, res) {
  const task = await tasksService.getById(req.params.id);
  if (!task) return res.status(404).json({ error: 'Задача не найдена' });
  res.json(task);
}

// POST /api/tasks
async function create(req, res) {
  const task = await tasksService.create(req.body);
  if (!task) return res.status(400).json({ error: 'Исполнителя с таким userId не существует' });
  res.status(201).json(task);
}

// PATCH /api/tasks/:id
async function update(req, res) {
  const task = await tasksService.update(req.params.id, req.body);
  if (!task) return res.status(404).json({ error: 'Задача не найдена' });
  res.json(task);
}

// DELETE /api/tasks/:id
async function remove(req, res) {
  const deleted = await tasksService.remove(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Задача не найдена' });
  res.json({ deleted: true });
}

export { list, getById, create, update, remove };
