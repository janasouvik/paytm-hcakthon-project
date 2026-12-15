import { Router } from 'express';
import {
  getActions,
  getImpact,
  patchActionStatus,
  postAction,
} from '../controllers/actionController';
import { getSegments } from '../controllers/analyticsController';
import {
  getSettings,
  resetDemoData,
  updateSettings,
} from '../controllers/settingsController';
import { requireAuth } from '../middleware/auth';

export const actionRouter = Router();
actionRouter.use(requireAuth);
actionRouter.get('/', getActions);
actionRouter.post('/', postAction);
actionRouter.patch('/:id/status', patchActionStatus);

export const impactRouter = Router();
impactRouter.use(requireAuth);
impactRouter.get('/', getImpact);

export const merchantRouter = Router();
merchantRouter.use(requireAuth);
merchantRouter.get('/segments', getSegments);

export const settingsRouter = Router();
settingsRouter.use(requireAuth);
settingsRouter.get('/', getSettings);
settingsRouter.patch('/merchant', updateSettings);
settingsRouter.post('/demo-reset', resetDemoData);
