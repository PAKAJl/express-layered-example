import { Router } from 'express';
import * as controller from '../controllers/users.controller.js';

/** РОУТЫ ПОЛЬЗОВАТЕЛЕЙ */
const router = Router();

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.get('/:id/tasks', controller.tasks);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

export default router;
