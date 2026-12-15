import mongoose from 'mongoose';
import { env } from './env';

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log(`[db] Connected to MongoDB`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
