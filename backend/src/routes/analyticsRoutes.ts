import { Router } from 'express';
import {
  exportReport,
  getChannels,
  getDashboard,
  getLeakage,
  getReports,
} from '../controllers/analyticsController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);
router.get('/dashboard', getDashboard);
router.get('/channels', getChannels);
router.get('/leakage', getLeakage);
router.get('/reports', getReports);
router.get('/reports/export', exportReport);

export default router;
