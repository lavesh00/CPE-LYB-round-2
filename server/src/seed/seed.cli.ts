import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { seedDatabase } from './seed';

/** `npm run seed` - wipes the database and loads the fictional Plant X dataset. */
async function main() {
  process.env.SEED_ON_BOOT = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const summary = await seedDatabase(app.get(DataSource));
  console.log('Seeded fictional demo data:', summary);
  await app.close();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
