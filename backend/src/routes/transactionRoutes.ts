import { Router } from 'express';
import multer from 'multer';
import {
  commitCsvImport,
  exportTransactions,
  getTransactionDetail,
  getTransactions,
  getCheckoutOrderDetail,
  postAnalyzeCheckout,
  postCancelCheckoutOrder,
  postCompleteCheckoutPayment,
  postCreateCheckoutOrder,
  postRecordCheckout,
  postStartCheckoutPayment,
  previewCsvImport,
} from '../controllers/transactionController';
import { requireAuth } from '../middleware/auth';
import { aiRateLimiter } from '../middleware/rateLimiter';

import { AppError } from '../utils/AppError';

const ALLOWED_CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isCsvExt = file.originalname.toLowerCase().endsWith('.csv');
    const isCsvMime = ALLOWED_CSV_MIME_TYPES.has(file.mimetype);
    if (isCsvExt || isCsvMime) {
      cb(null, true);
      return;
    }
    cb(new AppError('Only CSV files (.csv) are supported for transaction imports', 400, 'INVALID_FILE_TYPE'));
  },
});

const router = Router();

router.use(requireAuth);
router.get('/', getTransactions);
router.get('/export', exportTransactions);
router.post('/checkout/analyze', aiRateLimiter, postAnalyzeCheckout);
router.post('/checkout/record', postRecordCheckout);
router.post('/checkout/orders', postCreateCheckoutOrder);
router.get('/checkout/orders/:orderId', getCheckoutOrderDetail);
router.post('/checkout/orders/:orderId/pay', postStartCheckoutPayment);
router.post('/checkout/orders/:orderId/complete', postCompleteCheckoutPayment);
router.post('/checkout/orders/:orderId/cancel', postCancelCheckoutOrder);
router.post('/import/preview', upload.single('file'), previewCsvImport);
router.post('/import/commit', upload.single('file'), commitCsvImport);
router.get('/:id', getTransactionDetail);

export default router;
