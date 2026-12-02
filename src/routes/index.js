import { Router } from 'express';
import tasksRoutes from './tasks.routes.js';
import usersRoutes from './users.routes.js';

/**
 * Корневой роутер API — «оглавление» проекта.
 * Добавили фичу? Здесь появляется одна строка router.use(...).
 */
const router = Router();

router.get('/health', (req, res) => res.json({ status: 'ok' }));

router.use('/tasks', tasksRoutes);
router.use('/users', usersRoutes);

export default router;
