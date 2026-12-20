import { Router } from 'express';
import { getMe, loadDemoData, syncUser } from '../controllers/authController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/me', requireAuth, getMe);
router.post('/sync', requireAuth, syncUser);
router.post('/demo', requireAuth, loadDemoData);

export default router;
