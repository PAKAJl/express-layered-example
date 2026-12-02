import { Router } from 'express';
import * as controller from '../controllers/tasks.controller.js';

/** РОУТЫ ЗАДАЧ — только карта URL, всё API фичи видно одним взглядом. */
const router = Router();

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

export default router;
