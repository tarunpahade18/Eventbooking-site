import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PublicUser, toPublicUser } from '../users/user.model';
import { UserRepository } from '../users/user.repository';
import { AccessTokenPayload } from './auth.service';

type AuthenticatedRequest = Request & { user?: PublicUser };

/**
 * Verifies the bearer token and loads the account on every request, so deleted
 * accounts lose access immediately instead of when their token expires.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UserRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException('Please log in to continue.');
    }

    const payload = await this.verifyToken(token);
    const user = this.users.findById(Number(payload.sub));
    if (!user) {
      throw new UnauthorizedException('This account no longer exists.');
    }

    request.user = toPublicUser(user);
    return true;
  }

  private async verifyToken(token: string): Promise<AccessTokenPayload> {
    try {
      return await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Your session is invalid or has expired. Please log in again.');
    }
  }
}

function extractBearerToken(header: string | undefined): string | undefined {
  const [scheme, token] = header?.split(' ') ?? [];
  return scheme === 'Bearer' && token ? token : undefined;
}
