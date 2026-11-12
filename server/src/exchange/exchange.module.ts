import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BatchesService } from './batches.service';
import { EXCHANGE_ENTITIES } from './entities';
import { EventsService } from './events.service';
import {
  BatchesController,
  CollectorController,
  ListingsController,
  NotificationsController,
  RewardsController,
  TraceController,
} from './exchange.controller';
import { ListingsService } from './listings.service';
import { MatchingService } from './matching.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature(EXCHANGE_ENTITIES)],
  controllers: [
    ListingsController,
    CollectorController,
    BatchesController,
    TraceController,
    NotificationsController,
    RewardsController,
  ],
  providers: [EventsService, MatchingService, ListingsService, BatchesService],
  exports: [EventsService, MatchingService, ListingsService, BatchesService, TypeOrmModule],
})
export class ExchangeModule {}
