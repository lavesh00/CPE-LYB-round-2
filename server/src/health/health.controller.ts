import { Controller, Get, Inject } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AI_PROVIDER, AiProvider } from '../classification/ai.provider';
import { Public } from '../common/auth.decorators';

@Controller('api/health')
export class HealthController {
  constructor(
    private readonly ds: DataSource,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
  ) {}

  @Public()
  @Get()
  async health() {
    let database = 'down';
    try {
      await this.ds.query('SELECT 1');
      database = 'up';
    } catch {
      database = 'down';
    }
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      database,
      ai: { provider: this.ai.name, model: this.ai.model, configured: this.ai.isConfigured() },
      time: new Date().toISOString(),
    };
  }
}
