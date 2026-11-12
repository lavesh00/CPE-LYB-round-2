import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Batch, Classification, Listing } from '../exchange/entities';
import { AI_PROVIDER, GeminiProvider } from './ai.provider';
import { ClassificationController } from './classification.controller';
import { ClassificationService } from './classification.service';

@Module({
  imports: [TypeOrmModule.forFeature([Classification, Listing, Batch])],
  controllers: [ClassificationController],
  providers: [ClassificationService, GeminiProvider, { provide: AI_PROVIDER, useExisting: GeminiProvider }],
  exports: [ClassificationService, AI_PROVIDER],
})
export class ClassificationModule {}
