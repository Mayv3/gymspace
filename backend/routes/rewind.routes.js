import { Router } from 'express';
import { getRewind, getRewinds, getRewindsDisponibles, postGenerarRewinds } from '../controllers/rewind.controller.js';

const router = Router();

router.get('/', getRewinds);
router.get('/disponibles', getRewindsDisponibles); // antes de /:dni
router.post('/generar', postGenerarRewinds);
router.get('/:dni', getRewind);

export default router;
