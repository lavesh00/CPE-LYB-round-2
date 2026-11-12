import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Area, PartnerProfile, User } from './user.entity';

export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    orgName: u.orgName,
    orgType: u.orgType,
    role: u.role,
    status: u.status,
    areaId: u.areaId,
    address: u.address,
    lat: u.lat,
    lng: u.lng,
    phone: u.phone,
    isSample: u.isSample,
    createdAt: u.createdAt,
    profile: u.profile
      ? {
          acceptedTypes: u.profile.acceptedTypes,
          serviceRadiusKm: u.profile.serviceRadiusKm,
          capacityKg: u.profile.capacityKg,
          minLotKg: u.profile.minLotKg,
          workingDays: u.profile.workingDays,
          isAvailable: u.profile.isAvailable,
        }
      : null,
  };
}
export type PublicUser = ReturnType<typeof publicUser>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(PartnerProfile) private readonly profiles: Repository<PartnerProfile>,
    @InjectRepository(Area) private readonly areas: Repository<Area>,
  ) {}

  findByEmail(email: string) {
    return this.users.findOne({ where: { email: email.toLowerCase() } });
  }

  findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  async getWithProfile(id: string) {
    const u = await this.users.findOne({ where: { id }, relations: { profile: true } });
    if (!u) throw new NotFoundException('User not found');
    return u;
  }

  listAreas() {
    return this.areas.find({ order: { name: 'ASC' } });
  }

  async getArea(id: string) {
    const a = await this.areas.findOne({ where: { id } });
    if (!a) throw new NotFoundException('Unknown area');
    return a;
  }

  saveUser(u: User) {
    return this.users.save(u);
  }

  saveProfile(p: PartnerProfile) {
    return this.profiles.save(p);
  }

  createUser(data: Partial<User>) {
    return this.users.create(data);
  }

  createProfile(data: Partial<PartnerProfile>) {
    return this.profiles.create(data);
  }
}
