import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { clerkMiddleware } from '@clerk/express';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import { requestLogger } from './middleware/requestLogger';
import authRoutes from './routes/authRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import transactionRoutes from './routes/transactionRoutes';
import aiRoutes from './routes/aiRoutes';
import simulatorRoutes from './routes/simulatorRoutes';
import {
  actionRouter,
  impactRouter,
  merchantRouter,
  settingsRouter,
} from './routes/growthRoutes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(requestLogger);
  app.use('/api', apiRateLimiter);
  app.use(clerkMiddleware());

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        service: 'vyapariq-api',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/transactions', transactionRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/simulator', simulatorRoutes);
  app.use('/api/v1/actions', actionRouter);
  app.use('/api/v1/impact', impactRouter);
  app.use('/api/v1/merchants', merchantRouter);
  app.use('/api/v1/settings', settingsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
