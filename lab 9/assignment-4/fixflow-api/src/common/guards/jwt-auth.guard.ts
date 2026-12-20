import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthenticatedUser } from '../types/authenticated-user.type';

/**
 * Authenticates requests using a Bearer JWT access token.
 * Rejects missing, malformed, invalid, or expired tokens with 401 Unauthorized.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const requestId = request.requestId ?? 'unknown';

    const authHeader: unknown = request.headers?.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      this.logger.warn(
        `[Guard:JwtAuth] Rejected (missing/malformed Bearer token) requestId=${requestId}`,
      );
      throw new UnauthorizedException('Missing or invalid authorization token');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      this.logger.warn(
        `[Guard:JwtAuth] Rejected (empty token) requestId=${requestId}`,
      );
      throw new UnauthorizedException('Missing or invalid authorization token');
    }

    try {
      const secret = this.configService.get<string>('JWT_SECRET');
      const payload = await this.jwtService.verifyAsync<AuthenticatedUser>(
        token,
        { secret },
      );
      request.user = payload;
      return true;
    } catch {
      this.logger.warn(
        `[Guard:JwtAuth] Rejected (invalid or expired token) requestId=${requestId}`,
      );
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
