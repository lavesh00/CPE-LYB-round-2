import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { IS_PUBLIC, ROLES_KEY } from './auth.decorators';
import { Actor, Role } from './domain';

interface TokenPayload {
  sub: string;
  role: Role;
  tv: number;
}

/**
 * Deny-by-default authentication. Verifies the JWT, then reloads the user so
 * that a suspended account or a logged-out token (tokenVersion bumped) stops
 * working immediately, and the role always comes from the database.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException('Please sign in');
    }

    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      if (isPublic) return true;
      throw new UnauthorizedException('Session expired, please sign in again');
    }

    const user = await this.users.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) {
      if (isPublic) return true;
      throw new UnauthorizedException('Session expired, please sign in again');
    }
    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('This account is suspended');
    }

    const actor: Actor = {
      id: user.id,
      role: user.role as Role,
      email: user.email,
      displayName: user.displayName,
      orgName: user.orgName,
    };
    req.user = actor;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles || roles.length === 0) return true;
    const user: Actor | undefined = ctx.switchToHttp().getRequest().user;
    if (!user) throw new UnauthorizedException('Please sign in');
    if (!roles.includes(user.role)) {
      throw new ForbiddenException(`This action is not available to the ${user.role.toLowerCase()} role`);
    }
    return true;
  }
}
