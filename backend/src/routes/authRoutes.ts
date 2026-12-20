import { Router } from 'express';
import { getMe, loadDemoData } from '../controllers/authController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/me', requireAuth, getMe);
router.post('/demo', requireAuth, loadDemoData);

export default router;
