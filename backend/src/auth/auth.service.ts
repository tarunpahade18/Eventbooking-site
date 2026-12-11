import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRecord, PublicUser, toPublicUser } from '../users/user.model';
import { UserRepository } from '../users/user.repository';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { PasswordHasher } from './password.hasher';

export interface AccessTokenPayload {
  sub: string;
  role: string;
}

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    if (this.users.findByEmail(dto.email)) {
      throw new ConflictException('This email is already registered.');
    }

    const user = this.users.create({
      name: dto.name,
      email: dto.email,
      passwordHash: await this.passwords.hash(dto.password),
      role: 'user',
    });
    return this.issueSession(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = this.users.findByEmail(dto.email);
    const passwordMatches = user ? await this.passwords.verify(dto.password, user.passwordHash) : false;

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    return this.issueSession(user);
  }

  private async issueSession(user: UserRecord): Promise<AuthResponse> {
    const payload: AccessTokenPayload = { sub: String(user.id), role: user.role };
    return { accessToken: await this.jwt.signAsync(payload), user: toPublicUser(user) };
  }
}
