import { Router } from 'express';
import multer from 'multer';
import {
  askAdvisor,
  getConversations,
  getRecommendations,
  getVoiceStatus,
  patchRecommendationStatus,
  postRefreshRecommendations,
  postVoiceQuery,
  postVoiceStt,
  postVoiceTts,
} from '../controllers/aiController';
import { requireAuth } from '../middleware/auth';
import { aiRateLimiter } from '../middleware/rateLimiter';
import { AppError } from '../utils/AppError';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
]);

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase();
    const isExtOk = /\.(webm|ogg|wav|mp3|mp4|m4a|aac)$/.test(ext);
    if (ALLOWED_AUDIO_MIMES.has(file.mimetype) || isExtOk) {
      cb(null, true);
      return;
    }
    cb(
      new AppError(
        'Unsupported audio format. Please record using your microphone.',
        400,
        'INVALID_AUDIO_TYPE'
      )
    );
  },
});

const router = Router();

router.use(requireAuth);
router.get('/conversations', getConversations);
router.post('/ask', aiRateLimiter, askAdvisor);
router.get('/recommendations', getRecommendations);
router.post('/recommendations/refresh', postRefreshRecommendations);
router.patch('/recommendations/:id/status', patchRecommendationStatus);

router.get('/voice/capabilities', getVoiceStatus);
router.post('/voice/stt', aiRateLimiter, audioUpload.single('file'), postVoiceStt);
router.post('/voice/query', aiRateLimiter, postVoiceQuery);
router.post('/voice/tts', aiRateLimiter, postVoiceTts);

export default router;
