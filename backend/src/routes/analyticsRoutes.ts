import { Router } from 'express';
import {
  getChannels,
  getDashboard,
  getLeakage,
} from '../controllers/analyticsController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);
router.get('/dashboard', getDashboard);
router.get('/channels', getChannels);
router.get('/leakage', getLeakage);

export default router;
