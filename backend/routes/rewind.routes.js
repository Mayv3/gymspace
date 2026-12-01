import { Router } from 'express';
import { getRewind } from '../controllers/rewind.controller.js';

const router = Router();

router.get('/:dni', getRewind);

export default router;
