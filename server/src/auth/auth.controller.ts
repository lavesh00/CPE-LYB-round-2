import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../common/auth.decorators';
import { Actor } from '../common/domain';
import { LoginDto, RegisterDto } from '../users/users.dto';
import { publicUser, UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

const loginLimit = () => Number(process.env.RATE_LOGIN_PER_MIN ?? 10);

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Throttle({ default: { limit: loginLimit, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: loginLimit, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @HttpCode(200)
  @Post('logout')
  logout(@CurrentUser() actor: Actor) {
    return this.auth.logout(actor);
  }

  @Get('me')
  async me(@CurrentUser() actor: Actor) {
    return publicUser(await this.users.getWithProfile(actor.id));
  }
}
