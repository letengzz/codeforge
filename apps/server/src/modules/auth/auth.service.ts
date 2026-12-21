import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OperationResult, Prisma, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { parseDurationToSeconds } from '../../common/utils/duration.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload, RefreshTokenPayload } from './auth.types.js';
import type { RegisterDto } from './dto/register.dto.js';

const PASSWORD_HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export interface LoginMetadata {
  userAgent?: string;
  ipAddress?: string;
}

const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  nickname: true,
  email: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private get refreshTtlDays(): number {
    const raw = this.config.get<string | number>('JWT_REFRESH_TTL_DAYS', 14);
    const days = Number(raw);
    return Number.isFinite(days) && days > 0 ? days : 14;
  }

  private get accessTtlSeconds(): number {
    return parseDurationToSeconds(this.config.get<string>('JWT_ACCESS_TTL', '15m'));
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async issueAccessToken(userId: string, sessionId: string): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: userId,
      sid: sessionId,
      typ: 'access',
    };
    return this.jwt.signAsync(payload);
  }

  private async issueRefreshToken(userId: string, sessionId: string): Promise<string> {
    const secret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const tokenId = randomBytes(32).toString('hex');
    const payload: RefreshTokenPayload = {
      sub: userId,
      sid: sessionId,
      jti: tokenId,
      typ: 'refresh',
    };
    return this.jwt.signAsync(payload, {
      secret,
      expiresIn: this.refreshTtlDays * 24 * 60 * 60,
    });
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.sysUser.findFirst({
      where: {
        OR: [{ username: dto.username }, { email }],
      },
      select: { id: true },
    });
    if (existing) throw new ConflictException('用户名或邮箱已被使用');

    const passwordHash = await argon2.hash(dto.password, PASSWORD_HASH_OPTIONS);

    try {
      return await this.prisma.sysUser.create({
        data: {
          username: dto.username,
          email,
          nickname: dto.nickname?.trim() || dto.username,
          passwordHash,
          status: UserStatus.ACTIVE,
        },
        select: PUBLIC_USER_SELECT,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('用户名或邮箱已被使用');
      }
      throw error;
    }
  }

  async login(account: string, password: string, metadata: LoginMetadata = {}) {
    const user = await this.prisma.sysUser.findFirst({
      where: {
        OR: [{ username: account }, { email: account.toLowerCase() }],
        deletedAt: null,
      },
    });

    const valid = user
      ? await argon2.verify(user.passwordHash, password).catch(() => false)
      : false;

    if (!user || !valid || user.status !== UserStatus.ACTIVE) {
      await this.audit.record({
        actorId: user?.id ?? null,
        action: 'auth:login',
        resourceType: 'session',
        result: OperationResult.FAILURE,
        meta: { ip: metadata.ipAddress, userAgent: metadata.userAgent },
        detail: { account },
      });
      throw new UnauthorizedException('账号或密码错误');
    }

    const sessionId = randomUUID();
    const refreshToken = await this.issueRefreshToken(user.id, sessionId);
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
    const deviceInfo: Record<string, string> = {};
    if (metadata.userAgent) deviceInfo.userAgent = metadata.userAgent;
    if (metadata.ipAddress) deviceInfo.ipAddress = metadata.ipAddress;

    await this.prisma.sysUserSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: this.hashToken(refreshToken),
        expiresAt,
        ...(Object.keys(deviceInfo).length > 0
          ? { deviceInfo: deviceInfo as Prisma.InputJsonValue }
          : {}),
      },
    });
    await this.prisma.sysUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = await this.issueAccessToken(user.id, sessionId);

    await this.audit.record({
      actorId: user.id,
      action: 'auth:login',
      resourceType: 'session',
      resourceId: sessionId,
      meta: { ip: metadata.ipAddress, userAgent: metadata.userAgent },
      detail: { username: user.username },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.accessTtlSeconds,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
      },
    };
  }

  async refresh(refreshToken: string) {
    const secret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret,
      });
    } catch {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }
    if (
      payload.typ !== 'refresh' ||
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }

    const session = await this.prisma.sysUserSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true, refreshTokenHash: true },
    });
    if (!session) throw new UnauthorizedException('登录状态已失效');

    const incomingHash = this.hashToken(refreshToken);
    const expected = Buffer.from(session.refreshTokenHash, 'hex');
    const incoming = Buffer.from(incomingHash, 'hex');

    if (expected.length !== incoming.length || !timingSafeEqual(expected, incoming)) {
      // 旧 Refresh Token 重放：撤销该会话，要求重新登录。
      await this.prisma.sysUserSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('刷新令牌已失效，请重新登录');
    }

    const user = await this.prisma.sysUser.findFirst({
      where: {
        id: session.userId,
        status: UserStatus.ACTIVE,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!user) {
      await this.prisma.sysUserSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('用户不存在或已停用');
    }

    const nextRefresh = await this.issueRefreshToken(session.userId, session.id);
    const nextHash = this.hashToken(nextRefresh);

    // 条件更新，防止同一 Refresh Token 并发刷新造成双重成功。
    const updated = await this.prisma.sysUserSession.updateMany({
      where: {
        id: session.id,
        userId: session.userId,
        refreshTokenHash: incomingHash,
        revokedAt: null,
      },
      data: { refreshTokenHash: nextHash },
    });
    if (updated.count !== 1) {
      throw new UnauthorizedException('刷新令牌已使用，请重新登录');
    }

    return {
      accessToken: await this.issueAccessToken(session.userId, session.id),
      refreshToken: nextRefresh,
      tokenType: 'Bearer',
      expiresIn: this.accessTtlSeconds,
    };
  }

  async logout(userId: string, sessionId: string) {
    await this.prisma.sysUserSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  async logoutAll(userId: string) {
    const result = await this.prisma.sysUserSession.updateMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    return { success: true, revokedCount: result.count };
  }
}
