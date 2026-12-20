import mongoose from 'mongoose';
import { env } from './env';

export interface DatabaseStatus {
  status: 'connected' | 'connecting' | 'disconnected';
  ready: boolean;
  readyState: number;
  host: string | null;
  name: string | null;
  lastError: string | null;
  retryAttempt: number;
}

const MAX_RETRY_ATTEMPTS = 5;
const BASE_RETRY_DELAY_MS = 2000;
const MAX_RETRY_DELAY_MS = 30000;

let listenersAttached = false;
let activeConnectPromise: Promise<boolean> | null = null;
let retryTimer: NodeJS.Timeout | null = null;
let retryAttempt = 0;
let lastErrorMessage: string | null = null;
let isShuttingDown = false;
let onReadyCallback: (() => Promise<void> | void) | null = null;

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any accidental connection credentials if present in driver errors
  return raw.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@');
}

function getSafeHostFromUri(uri: string): string | null {
  try {
    return new URL(uri).hostname || null;
  } catch {
    return null;
  }
}

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    retryAttempt = 0;
    lastErrorMessage = null;
    console.log(`[db] Connected to MongoDB (${mongoose.connection.host || 'unknown host'})`);
    if (onReadyCallback) {
      Promise.resolve(onReadyCallback()).catch((err) => {
        console.error('[db] Post-connect hook failed:', sanitizeErrorMessage(err));
      });
    }
  });

  mongoose.connection.on('reconnected', () => {
    retryAttempt = 0;
    lastErrorMessage = null;
    console.log('[db] Reconnected to MongoDB');
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] Disconnected from MongoDB');
    if (!isShuttingDown && !activeConnectPromise && !retryTimer && env.NODE_ENV !== 'test') {
      scheduleReconnect(env.MONGODB_URI);
    }
  });

  mongoose.connection.on('error', (err) => {
    lastErrorMessage = sanitizeErrorMessage(err);
    console.error('[db] MongoDB connection error:', lastErrorMessage);
  });
}

function scheduleReconnect(uri: string): void {
  if (isShuttingDown || retryTimer || retryAttempt >= MAX_RETRY_ATTEMPTS) {
    if (retryAttempt >= MAX_RETRY_ATTEMPTS) {
      console.error(
        `[db] Exhausted ${MAX_RETRY_ATTEMPTS} MongoDB reconnection attempts. Fix Atlas Network Access / URI and restart or check /api/health/ready.`
      );
    }
    return;
  }

  retryAttempt += 1;
  const delayMs = Math.min(BASE_RETRY_DELAY_MS * Math.pow(2, retryAttempt - 1), MAX_RETRY_DELAY_MS);
  console.warn(`[db] Scheduling MongoDB reconnect attempt ${retryAttempt}/${MAX_RETRY_ATTEMPTS} in ${delayMs}ms`);

  retryTimer = setTimeout(() => {
    retryTimer = null;
    void attemptConnect(uri);
  }, delayMs);
}

async function attemptConnect(uri: string): Promise<boolean> {
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  if (activeConnectPromise) {
    return activeConnectPromise;
  }

  if (!uri || !uri.trim()) {
    lastErrorMessage = 'MONGODB_URI is missing or empty';
    console.error(`[db] ${lastErrorMessage}`);
    return false;
  }

  isShuttingDown = false;
  attachConnectionListeners();
  mongoose.set('strictQuery', true);

  const safeHost = getSafeHostFromUri(uri);

  activeConnectPromise = (async () => {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
      });
      retryAttempt = 0;
      lastErrorMessage = null;
      return true;
    } catch (err) {
      const msg = sanitizeErrorMessage(err);
      lastErrorMessage = msg;
      console.error(
        `[db] Failed to connect to MongoDB${safeHost ? ` (${safeHost})` : ''}: ${msg}`
      );
      if (msg.includes('IP') || msg.includes('whitelist') || msg.includes('ReplicaSetNoPrimary')) {
        console.error(
          '[db] Diagnostic: Verify your current public IP is allowlisted in MongoDB Atlas Network Access (https://cloud.mongodb.com/).'
        );
      }
      return false;
    } finally {
      activeConnectPromise = null;
    }
  })();

  const ok = await activeConnectPromise;
  if (!ok && !isShuttingDown && env.NODE_ENV !== 'test') {
    scheduleReconnect(uri);
  }
  return ok;
}

export function setOnDatabaseReady(cb: (() => Promise<void> | void) | null): void {
  onReadyCallback = cb;
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseStatus(): DatabaseStatus {
  const readyState = mongoose.connection.readyState;
  const status: DatabaseStatus['status'] =
    readyState === 1 ? 'connected' : readyState === 2 ? 'connecting' : 'disconnected';

  return {
    status,
    ready: readyState === 1,
    readyState,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
    lastError: lastErrorMessage,
    retryAttempt,
  };
}

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<void> {
  if (!uri || !uri.trim()) {
    throw new Error('MONGODB_URI is required');
  }
  if (mongoose.connection.readyState === 1) {
    return;
  }
  attachConnectionListeners();
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
}

export async function connectDatabaseWithRetry(uri: string = env.MONGODB_URI): Promise<boolean> {
  retryAttempt = 0;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  return attemptConnect(uri);
}

export async function disconnectDatabase(): Promise<void> {
  isShuttingDown = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}