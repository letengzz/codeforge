import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: Record<string, unknown>): Promise<AuthenticatedUser> {
    const sub = payload.sub;
    const sid = payload.sid;
    if (payload.typ !== 'access' || typeof sub !== 'string' || typeof sid !== 'string') {
      throw new UnauthorizedException('登录凭证无效');
    }

    const session = await this.prisma.sysUserSession.findFirst({
      where: {
        id: sid,
        userId: sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!session) throw new UnauthorizedException('登录状态已失效');

    const user = await this.prisma.sysUser.findFirst({
      where: { id: sub, status: UserStatus.ACTIVE, deletedAt: null },
      select: { id: true, username: true, nickname: true, email: true },
    });
    if (!user) throw new UnauthorizedException('用户不存在或已停用');

    return { ...user, sessionId: sid };
  }
}
