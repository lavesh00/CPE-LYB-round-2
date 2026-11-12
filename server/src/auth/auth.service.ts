import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Actor, ORG_TYPES } from '../common/domain';
import { EventsService } from '../exchange/events.service';
import { User } from '../users/user.entity';
import { LoginDto, RegisterDto } from '../users/users.dto';
import { publicUser, UsersService } from '../users/users.service';

const BCRYPT_COST = 12;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly events: EventsService,
  ) {}

  static hash(password: string, cost = BCRYPT_COST) {
    return bcrypt.hash(password, cost);
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.users.findByEmail(email)) {
      throw new ConflictException('An account with this email already exists');
    }
    if (!ORG_TYPES[dto.role].includes(dto.orgType)) {
      throw new BadRequestException(`Organisation type must be one of: ${ORG_TYPES[dto.role].join(', ')}`);
    }
    const isPartner = dto.role !== 'GENERATOR';
    if (isPartner && !dto.profile) {
      throw new BadRequestException('Collectors and recyclers must describe what they handle');
    }
    const area = await this.users.getArea(dto.areaId);

    const user = this.users.createUser({
      email,
      passwordHash: await AuthService.hash(dto.password),
      displayName: dto.displayName.trim(),
      orgName: dto.orgName.trim(),
      orgType: dto.orgType,
      role: dto.role,
      // Partners are vetted by the platform before they receive matches.
      status: isPartner ? 'PENDING' : 'ACTIVE',
      areaId: area.id,
      address: dto.address.trim(),
      lat: dto.lat ?? area.lat,
      lng: dto.lng ?? area.lng,
      phone: dto.phone ?? null,
    });
    await this.users.saveUser(user);

    if (isPartner && dto.profile) {
      await this.users.saveProfile(
        this.users.createProfile({
          userId: user.id,
          acceptedTypes: dto.profile.acceptedTypes,
          serviceRadiusKm: dto.profile.serviceRadiusKm,
          capacityKg: dto.profile.capacityKg,
          minLotKg: dto.role === 'RECYCLER' ? (dto.profile.minLotKg ?? 0) : 0,
          workingDays: dto.profile.workingDays,
          isAvailable: dto.profile.isAvailable ?? true,
        }),
      );
    }
    await this.events.record({
      entityType: 'user',
      entityId: user.id,
      actor: this.actorOf(user),
      action: 'user.registered',
      toStatus: user.status,
      note: `${user.orgName} registered as ${user.role.toLowerCase()}`,
    });
    return this.session(await this.users.getWithProfile(user.id));
  }

  async login(dto: LoginDto) {
    const user = await this.users.findByEmail(dto.email.trim());
    // Same message and similar timing whether or not the email exists.
    const ok = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv',
    );
    if (!user || !ok) throw new UnauthorizedException('Incorrect email or password');
    if (user.status === 'SUSPENDED') throw new UnauthorizedException('This account is suspended');
    return this.session(await this.users.getWithProfile(user.id));
  }

  /** Invalidates every token issued to this user so far. */
  async logout(actor: Actor) {
    const user = await this.users.findById(actor.id);
    if (user) {
      user.tokenVersion += 1;
      await this.users.saveUser(user);
      await this.events.record({
        entityType: 'user',
        entityId: user.id,
        actor,
        action: 'user.logout',
        note: 'Signed out; all sessions for this account ended',
      });
    }
    return { ok: true };
  }

  private session(user: User) {
    const access_token = this.jwt.sign({ sub: user.id, role: user.role, tv: user.tokenVersion });
    return { access_token, user: publicUser(user) };
  }

  private actorOf(u: User): Actor {
    return { id: u.id, role: u.role, email: u.email, displayName: u.displayName, orgName: u.orgName };
  }
}
