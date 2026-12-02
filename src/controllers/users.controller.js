import * as usersService from '../services/users.service.js';

/** КОНТРОЛЛЕР ПОЛЬЗОВАТЕЛЕЙ — та же схема, что и у задач. */

// GET /api/users?search=&limit=&offset=
async function list(req, res) {
  res.json(await usersService.list(req.query));
}

// GET /api/users/:id
async function getById(req, res) {
  const user = await usersService.getById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json(user);
}

// GET /api/users/:id/tasks
async function tasks(req, res) {
  const user = await usersService.getById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json(await usersService.tasks(req.params.id, req.query));
}

// POST /api/users
async function create(req, res) {
  const busy = await usersService.findByEmail(req.body.email);
  if (busy) return res.status(409).json({ error: `E-mail ${busy.email} уже занят` });

  res.status(201).json(await usersService.create(req.body));
}

// PATCH /api/users/:id
async function update(req, res) {
  const user = await usersService.getById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });

  if (req.body.email) {
    const busy = await usersService.findByEmail(req.body.email, user.id);
    if (busy) return res.status(409).json({ error: `E-mail ${busy.email} занят другим пользователем` });
  }

  res.json(await usersService.update(user.id, req.body));
}

// DELETE /api/users/:id
async function remove(req, res) {
  const deleted = await usersService.remove(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json({ deleted: true });
}

export { list, getById, tasks, create, update, remove };
