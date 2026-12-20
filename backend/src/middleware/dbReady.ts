import { Request, Response, NextFunction } from 'express';
import { isDatabaseConnected } from '../config/db';
import { AppError } from '../utils/AppError';

export function requireDatabaseReady(_req: Request, _res: Response, next: NextFunction): void {
  if (!isDatabaseConnected()) {
    next(
      new AppError(
        'Database is currently unavailable. Please check MongoDB Atlas connectivity and Network Access allowlist.',
        503,
        'DATABASE_UNAVAILABLE'
      )
    );
    return;
  }
  next();
}