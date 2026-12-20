import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { clerkMiddleware } from '@clerk/express';
import { env } from './config/env';
import { getDatabaseStatus, isDatabaseConnected } from './config/db';
import { requireDatabaseReady } from './middleware/dbReady';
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

function stripMongoOperators(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripMongoOperators);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('\0')) continue;
      clean[key] = stripMongoOperators(val);
    }
    return clean;
  }
  return value;
}

function sanitizeInputs(req: Request, _res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = stripMongoOperators(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleaned = stripMongoOperators(req.query) as Record<string, unknown>;
    for (const key of Object.keys(req.query)) {
      if (!(key in cleaned)) {
        delete (req.query as Record<string, unknown>)[key];
      }
    }
  }
  next();
}

export function createApp() {
  const app = express();
  const allowedOrigins = env.CLIENT_ORIGIN.split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin / curl / server-to-server requests with no Origin header, or whitelisted origins
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(sanitizeInputs);
  app.use(requestLogger);
  app.use('/api', apiRateLimiter);

  const healthHandler = (_req: Request, res: Response) => {
    const db = getDatabaseStatus();
    res.json({
      success: true,
      data: {
        service: 'vyapariq-api',
        status: 'ok',
        environment: env.NODE_ENV,
        database: db,
        timestamp: new Date().toISOString(),
      },
    });
  };

  const readinessHandler = (_req: Request, res: Response) => {
    const db = getDatabaseStatus();
    if (!isDatabaseConnected()) {
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'MongoDB is disconnected. Service is not ready for database requests.',
        },
        data: {
          ready: false,
          environment: env.NODE_ENV,
          database: db,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        ready: true,
        environment: env.NODE_ENV,
        database: db,
        timestamp: new Date().toISOString(),
      },
    });
  };

  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);
  app.get('/api/health/ready', readinessHandler);
  app.get('/api/v1/health/ready', readinessHandler);

  app.use(clerkMiddleware());

  app.use('/api/v1/auth', requireDatabaseReady, authRoutes);
  app.use('/api/v1/users', requireDatabaseReady, authRoutes);
  app.use('/api/users', requireDatabaseReady, authRoutes);
  app.use('/api/v1/analytics', requireDatabaseReady, analyticsRoutes);
  app.use('/api/v1/transactions', requireDatabaseReady, transactionRoutes);
  app.use('/api/v1/ai', requireDatabaseReady, aiRoutes);
  app.use('/api/v1/simulator', requireDatabaseReady, simulatorRoutes);
  app.use('/api/v1/actions', requireDatabaseReady, actionRouter);
  app.use('/api/v1/impact', requireDatabaseReady, impactRouter);
  app.use('/api/v1/merchants', requireDatabaseReady, merchantRouter);
  app.use('/api/v1/settings', requireDatabaseReady, settingsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
