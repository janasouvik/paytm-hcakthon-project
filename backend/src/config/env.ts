import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(5001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/vyapariq'),
  CLERK_PUBLISHABLE_KEY: z.string().optional().default(''),
  CLERK_SECRET_KEY: z.string().optional().default(''),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  LLM_PROVIDER: z.enum(['deterministic', 'gemini', 'sarvam']).default('deterministic'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  SARVAM_API_KEY: z.string().optional().default(''),
  SARVAM_MODEL: z.string().default('sarvam-105b'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Failed to parse environment variables');
}

if (!process.env.MONGODB_URI && parsed.data.NODE_ENV !== 'test') {
  console.warn('[env] MONGODB_URI not set in environment; falling back to local MongoDB URI.');
}

export const env = parsed.data;
