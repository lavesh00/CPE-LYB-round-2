import { BadRequestException, Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser, Public } from '../common/auth.decorators';
import { Actor, ORG_TYPES } from '../common/domain';
import { UpdateProfileDto } from './users.dto';
import { publicUser, UsersService } from './users.service';

@Controller('api')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Public()
  @Get('areas')
  areas() {
    return this.users.listAreas();
  }

  @Public()
  @Get('meta')
  meta() {
    return { orgTypes: ORG_TYPES };
  }

  @Get('profile')
  async me(@CurrentUser() actor: Actor) {
    return publicUser(await this.users.getWithProfile(actor.id));
  }

  @Patch('profile')
  async update(@CurrentUser() actor: Actor, @Body() dto: UpdateProfileDto) {
    const u = await this.users.getWithProfile(actor.id);
    if (dto.areaId && dto.areaId !== u.areaId) {
      const area = await this.users.getArea(dto.areaId);
      u.areaId = area.id;
      u.lat = dto.lat ?? area.lat;
      u.lng = dto.lng ?? area.lng;
    } else {
      if (dto.lat !== undefined) u.lat = dto.lat;
      if (dto.lng !== undefined) u.lng = dto.lng;
    }
    if (dto.displayName) u.displayName = dto.displayName;
    if (dto.orgName) u.orgName = dto.orgName;
    if (dto.address) u.address = dto.address;
    if (dto.phone !== undefined) u.phone = dto.phone;
    await this.users.saveUser(u);

    if (dto.profile) {
      if (!u.profile) throw new BadRequestException('Only collectors and recyclers have a partner profile');
      Object.assign(u.profile, {
        acceptedTypes: dto.profile.acceptedTypes,
        serviceRadiusKm: dto.profile.serviceRadiusKm,
        capacityKg: dto.profile.capacityKg,
        minLotKg: u.role === 'RECYCLER' ? (dto.profile.minLotKg ?? 0) : 0,
        workingDays: dto.profile.workingDays,
        isAvailable: dto.profile.isAvailable ?? u.profile.isAvailable,
      });
      await this.users.saveProfile(u.profile);
    }
    return publicUser(await this.users.getWithProfile(actor.id));
  }
}
