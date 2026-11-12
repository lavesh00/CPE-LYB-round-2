import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Actor, Role } from './domain';

export const IS_PUBLIC = 'isPublic';
/** Opt a route out of authentication. Everything else requires a valid token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES_KEY = 'roles';
/** Restrict a route to the given roles. Enforced by RolesGuard on the server. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** The authenticated user, or undefined on a public route with no token. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Actor | undefined => ctx.switchToHttp().getRequest().user,
);
