import { connectDatabase, disconnectDatabase } from '../config/db';
import { seedAllDemoData } from './seedService';

async function run() {
  try {
    await connectDatabase();
    console.log('[seed] Resetting and seeding synthetic VyaparIQ merchant dataset...');
    const { demoMerchant } = await seedAllDemoData(true);
    console.log(`[seed] Completed! Primary demo merchant: ${demoMerchant.businessName} (${demoMerchant.city})`);
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    console.error('[seed] Failed:', err);
    process.exit(1);
  }
}

run();
