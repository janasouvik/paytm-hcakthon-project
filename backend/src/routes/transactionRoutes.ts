import { Router } from 'express';
import multer from 'multer';
import {
  commitCsvImport,
  exportTransactions,
  getTransactionDetail,
  getTransactions,
  previewCsvImport,
} from '../controllers/transactionController';
import { requireAuth } from '../middleware/auth';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

router.use(requireAuth);
router.get('/', getTransactions);
router.get('/export', exportTransactions);
router.post('/import/preview', upload.single('file'), previewCsvImport);
router.post('/import/commit', upload.single('file'), commitCsvImport);
router.get('/:id', getTransactionDetail);

export default router;
