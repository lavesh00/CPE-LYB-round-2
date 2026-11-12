import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/auth.decorators';
import { Actor, PLASTIC_TYPES, PlasticType } from '../common/domain';
import { ImpactService } from './impact.service';

const parseDate = (v: string | undefined, end = false) => {
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new BadRequestException(`Invalid date "${v}"`);
  if (end && /^\d{4}-\d{2}-\d{2}$/.test(v)) d.setHours(23, 59, 59, 999);
  return d;
};

@Controller('api/impact')
export class ImpactController {
  constructor(private readonly svc: ImpactService) {}

  @Get()
  report(
    @CurrentUser() actor: Actor,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('plasticType') plasticType?: string,
    @Query('areaId') areaId?: string,
    @Query('includeSample') includeSample?: string,
  ) {
    if (plasticType && !(PLASTIC_TYPES as readonly string[]).includes(plasticType)) {
      throw new BadRequestException('Unknown plastic type');
    }
    return this.svc.report(actor, {
      from: parseDate(from),
      to: parseDate(to, true),
      plasticType: (plasticType as PlasticType) || undefined,
      areaId: areaId?.slice(0, 40) || undefined,
      includeSample: includeSample !== 'false',
    });
  }
}
