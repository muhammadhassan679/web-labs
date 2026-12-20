import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/types/authenticated-user.type';
import {
  FIXFLOW_STORE,
  FixFlowStore,
} from '../storage/fixflow-store.interface';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    return this.store.runExclusive(async () => {
      const existing = await this.store.findUserByEmail(dto.email);
      if (existing) {
        throw new ConflictException('Email is already registered');
      }

      const passwordHash = await bcrypt.hash(dto.password, 10);
      const created = await this.store.createUser({
        fullName: dto.fullName,
        email: dto.email,
        passwordHash,
        // Public registration always creates a REQUESTER
        role: Role.REQUESTER,
        supportedCategoryIds: [],
      });

      return this.usersService.toPublicUser(created);
    });
  }

  async login(dto: LoginDto) {
    const user = await this.store.findUserByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload: AuthenticatedUser = {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    };

    const secret = this.configService.get<string>('JWT_SECRET');
    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN') ?? '1h';

    const accessToken = await this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as never,
    });

    return {
      accessToken,
      user: this.usersService.toPublicUser(user),
    };
  }
}
