import { Router } from 'express';
import {
  askAdvisor,
  getConversations,
  getRecommendations,
  postRefreshRecommendations,
} from '../controllers/aiController';
import { requireAuth } from '../middleware/auth';
import { aiRateLimiter } from '../middleware/rateLimiter';

const router = Router();

router.use(requireAuth);
router.get('/conversations', getConversations);
router.post('/ask', aiRateLimiter, askAdvisor);
router.get('/recommendations', getRecommendations);
router.post('/recommendations/refresh', postRefreshRecommendations);

export default router;
