import { Router } from 'express';
import { getBaseline, runSimulation } from '../controllers/simulatorController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);
router.get('/baseline', getBaseline);
router.post('/run', runSimulation);

export default router;
