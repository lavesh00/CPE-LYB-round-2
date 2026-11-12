import './common/db';
import { Injectable, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { ClassificationModule } from './classification/classification.module';
import { JwtAuthGuard, RolesGuard } from './common/auth.guards';
import configuration from './config/configuration';
import { EXCHANGE_ENTITIES } from './exchange/entities';
import { ExchangeModule } from './exchange/exchange.module';
import { HealthModule } from './health/health.module';
import { ImpactModule } from './impact/impact.module';
import { seedDatabase } from './seed/seed';
import { Area, PartnerProfile, User } from './users/user.entity';
import { UsersModule } from './users/users.module';

/** Loads the fictional dataset the first time the app starts on an empty database. */
@Injectable()
class SeedOnBoot implements OnApplicationBootstrap {
  private readonly logger = new Logger('Seed');
  constructor(private readonly ds: DataSource) {}
  async onApplicationBootstrap() {
    if (process.env.SEED_ON_BOOT === 'false') return;
    const count = await this.ds.getRepository(User).count();
    if (count === 0) {
      const s = await seedDatabase(this.ds);
      this.logger.log(`Empty database: loaded fictional demo data (${s.listings} listings, ${s.batches} batches)`);
    }
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const entities = [User, PartnerProfile, Area, ...EXCHANGE_ENTITIES];
        if (config.get('db.type') === 'postgres') {
          return { type: 'postgres', url: config.get<string>('db.url'), entities, synchronize: true };
        }
        const file = config.get<string>('db.sqlitePath')!;
        if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
        return { type: 'better-sqlite3', database: file, entities, synchronize: true };
      },
    }),
    UsersModule,
    ExchangeModule,
    AuthModule,
    ClassificationModule,
    ImpactModule,
    AdminModule,
    HealthModule,
  ],
  providers: [
    SeedOnBoot,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
