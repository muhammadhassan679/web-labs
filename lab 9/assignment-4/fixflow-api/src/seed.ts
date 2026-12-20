import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { FIXFLOW_STORE, FixFlowStore } from './storage/fixflow-store.interface';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './storage/seed-data';

async function runSeed() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const store = app.get<FixFlowStore>(FIXFLOW_STORE);
    await store.resetWithSeed();

    const categories = await store.listCategories(false);
    const requests = await store.listRequests();

    console.log('=== FixFlow Seed Complete ===');
    console.log(`Demo password for all seeded accounts: ${DEMO_PASSWORD}\n`);
    console.log('Seeded Accounts:');
    for (const acc of DEMO_ACCOUNTS) {
      const cats =
        acc.supportedCategoryIds.length > 0
          ? ` | supportedCategoryIds=[${acc.supportedCategoryIds.join(', ')}]`
          : '';
      console.log(`  - #${acc.id} [${acc.role}] ${acc.email} (${acc.fullName})${cats}`);
    }

    console.log('\nSeeded Categories:');
    for (const cat of categories) {
      console.log(`  - #${cat.id} ${cat.name} (active=${cat.active})`);
    }

    console.log(`\nSeeded Service Requests: ${requests.length}`);
    for (const req of requests) {
      console.log(`  - #${req.id} [${req.status}] ${req.title}`);
    }
  } finally {
    await app.close();
  }
}

runSeed();
