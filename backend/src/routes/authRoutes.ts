import { Router } from 'express';
import {
  demoLogin,
  forgotPassword,
  getMe,
  login,
  register,
} from '../controllers/authController';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/demo', demoLogin);
router.post('/forgot-password', forgotPassword);
router.get('/me', requireAuth, getMe);

export default router;
