import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OperationResult, Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { AuthService } from './auth.service.js';

const ACCESS_SECRET = 'access-secret-for-tests-0123456789abcdef';
const REFRESH_SECRET = 'refresh-secret-for-tests-0123456789abcdef';
const PASSWORD = 'Str0ng_Password';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

interface FakePrisma {
  sysUser: {
    findFirst: Mock;
    findUnique: Mock;
    create: Mock;
    update: Mock;
  };
  sysUserSession: {
    create: Mock;
    findFirst: Mock;
    updateMany: Mock;
  };
}

describe('AuthService', () => {
  let prisma: FakePrisma;
  let audit: { record: Mock };
  let jwt: JwtService;
  let service: AuthService;
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await argon2.hash(PASSWORD, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    prisma = {
      sysUser: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: 'u1' }),
      },
      sysUserSession: {
        create: vi.fn().mockResolvedValue({ id: 's1' }),
        findFirst: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    audit = { record: vi.fn().mockResolvedValue(undefined) };
    const config = new ConfigService({
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL_DAYS: 14,
    });
    jwt = new JwtService({
      secret: ACCESS_SECRET,
      signOptions: { expiresIn: 900 },
    });
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt,
      config,
      audit as unknown as AuditService,
    );
  });

  describe('register', () => {
    it('创建用户时使用 Argon2id 哈希密码并规范化邮箱', async () => {
      prisma.sysUser.findFirst.mockResolvedValue(null);
      prisma.sysUser.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
        id: 'u1',
        username: data.username,
        nickname: data.nickname,
        email: data.email,
      }));

      const result = await service.register({
        username: 'alice',
        password: PASSWORD,
        email: ' Alice@Example.COM ',
        nickname: '爱丽丝',
      });

      expect(result).toEqual({
        id: 'u1',
        username: 'alice',
        nickname: '爱丽丝',
        email: 'alice@example.com',
      });
      const createArgs = prisma.sysUser.create.mock.calls[0]?.[0] as {
        data: { passwordHash: string; email: string; status: string };
      };
      expect(createArgs.data.email).toBe('alice@example.com');
      expect(createArgs.data.status).toBe('ACTIVE');
      expect(createArgs.data.passwordHash).toMatch(/^\$argon2id\$/);
      expect(createArgs.data.passwordHash).not.toContain(PASSWORD);
      await expect(argon2.verify(createArgs.data.passwordHash, PASSWORD)).resolves.toBe(true);
    });

    it('昵称缺省时使用用户名', async () => {
      prisma.sysUser.findFirst.mockResolvedValue(null);
      prisma.sysUser.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
        id: 'u1',
        username: data.username,
        nickname: data.nickname,
        email: data.email,
      }));

      await service.register({
        username: 'bob',
        password: PASSWORD,
        email: 'bob@example.com',
      });

      const createArgs = prisma.sysUser.create.mock.calls[0]?.[0] as {
        data: { nickname: string };
      };
      expect(createArgs.data.nickname).toBe('bob');
    });

    it('用户名或邮箱已存在时抛出 409', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({ id: 'existing' });
      await expect(
        service.register({
          username: 'alice',
          password: PASSWORD,
          email: 'alice@example.com',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.sysUser.create).not.toHaveBeenCalled();
    });

    it('并发唯一约束冲突转换为 409', async () => {
      prisma.sysUser.findFirst.mockResolvedValue(null);
      prisma.sysUser.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        }),
      );
      await expect(
        service.register({
          username: 'alice',
          password: PASSWORD,
          email: 'alice@example.com',
        }),
      ).rejects.toThrow('用户名或邮箱已被使用');
    });
  });

  describe('login', () => {
    const activeUser = () => ({
      id: 'u1',
      username: 'alice',
      nickname: '爱丽丝',
      email: 'alice@example.com',
      passwordHash,
      status: 'ACTIVE',
      deletedAt: null,
    });

    it('登录成功时签发令牌并保存 Refresh Token 哈希与会话', async () => {
      prisma.sysUser.findFirst.mockResolvedValue(activeUser());

      const result = await service.login('alice', PASSWORD, {
        ipAddress: '127.0.0.1',
        userAgent: 'vitest-agent',
      });

      expect(result).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: 900,
        user: {
          id: 'u1',
          username: 'alice',
          nickname: '爱丽丝',
          email: 'alice@example.com',
        },
      });
      expect(result).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(result)).not.toContain('passwordHash');

      const accessPayload = await jwt.verifyAsync<Record<string, unknown>>(result.accessToken, {
        secret: ACCESS_SECRET,
      });
      const refreshPayload = await jwt.verifyAsync<Record<string, unknown>>(result.refreshToken, {
        secret: REFRESH_SECRET,
      });
      expect(accessPayload).toMatchObject({
        sub: 'u1',
        typ: 'access',
      });
      expect(refreshPayload).toMatchObject({
        sub: 'u1',
        typ: 'refresh',
      });
      expect(accessPayload.sid).toBe(refreshPayload.sid);
      expect(refreshPayload.jti).toMatch(/^[0-9a-f]{64}$/);

      const sessionArgs = prisma.sysUserSession.create.mock.calls[0]?.[0] as {
        data: {
          id: string;
          userId: string;
          refreshTokenHash: string;
          expiresAt: Date;
          deviceInfo?: Record<string, string>;
        };
      };
      expect(sessionArgs.data.id).toBe(accessPayload.sid);
      expect(sessionArgs.data.userId).toBe('u1');
      expect(sessionArgs.data.refreshTokenHash).toBe(sha256(result.refreshToken));
      expect(sessionArgs.data.refreshTokenHash).not.toBe(result.refreshToken);
      expect(sessionArgs.data.deviceInfo).toEqual({
        userAgent: 'vitest-agent',
        ipAddress: '127.0.0.1',
      });
      const ttlMs = sessionArgs.data.expiresAt.getTime() - Date.now();
      expect(ttlMs).toBeGreaterThan(13.9 * 24 * 60 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(14 * 24 * 60 * 60 * 1000);
      expect(prisma.sysUser.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'u1' } }),
      );

      const auditArgs = audit.record.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(auditArgs).toMatchObject({
        actorId: 'u1',
        action: 'auth:login',
        resourceType: 'session',
      });
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain(PASSWORD);
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain(result.refreshToken);
    });

    it('用户不存在、密码错误、用户被禁用时返回相同提示', async () => {
      const messages: string[] = [];

      prisma.sysUser.findFirst.mockResolvedValue(null);
      await service.login('ghost', PASSWORD).catch((error: Error) => {
        messages.push(error.message);
      });

      prisma.sysUser.findFirst.mockResolvedValue(activeUser());
      await service.login('alice', 'Wrong_Password').catch((error: Error) => {
        messages.push(error.message);
      });

      prisma.sysUser.findFirst.mockResolvedValue({
        ...activeUser(),
        status: 'DISABLED',
      });
      await service.login('alice', PASSWORD).catch((error: Error) => {
        messages.push(error.message);
      });

      expect(messages).toEqual(['账号或密码错误', '账号或密码错误', '账号或密码错误']);
      expect(prisma.sysUserSession.create).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledTimes(3);
      expect(audit.record.mock.calls[0]?.[0]).toMatchObject({
        result: OperationResult.FAILURE,
        action: 'auth:login',
      });
    });
  });

  describe('refresh', () => {
    async function createRefreshFixture() {
      const userId = 'u1';
      const sessionId = randomUUID();
      const refreshToken = await jwt.signAsync(
        { sub: userId, sid: sessionId, jti: 'jti-1', typ: 'refresh' },
        { secret: REFRESH_SECRET, expiresIn: 3600 },
      );
      return {
        userId,
        sessionId,
        refreshToken,
        session: {
          id: sessionId,
          userId,
          refreshTokenHash: sha256(refreshToken),
        },
      };
    }

    it('刷新成功时轮换 Refresh Token 并更新会话哈希', async () => {
      const fixture = await createRefreshFixture();
      prisma.sysUserSession.findFirst.mockResolvedValue(fixture.session);
      prisma.sysUser.findFirst.mockResolvedValue({ id: 'u1' });

      const result = await service.refresh(fixture.refreshToken);

      expect(result.refreshToken).not.toBe(fixture.refreshToken);
      expect(result.tokenType).toBe('Bearer');
      expect(result.expiresIn).toBe(900);

      const nextHash = sha256(result.refreshToken);
      expect(nextHash).not.toBe(fixture.session.refreshTokenHash);
      expect(prisma.sysUserSession.updateMany).toHaveBeenCalledWith({
        where: {
          id: fixture.sessionId,
          userId: 'u1',
          refreshTokenHash: fixture.session.refreshTokenHash,
          revokedAt: null,
        },
        data: { refreshTokenHash: nextHash },
      });

      const nextRefreshPayload = await jwt.verifyAsync<Record<string, unknown>>(
        result.refreshToken,
        { secret: REFRESH_SECRET },
      );
      expect(nextRefreshPayload).toMatchObject({
        sub: 'u1',
        sid: fixture.sessionId,
        typ: 'refresh',
      });
      expect(nextRefreshPayload.jti).not.toBe('jti-1');

      const accessPayload = await jwt.verifyAsync<Record<string, unknown>>(result.accessToken, {
        secret: ACCESS_SECRET,
      });
      expect(accessPayload).toMatchObject({
        sub: 'u1',
        sid: fixture.sessionId,
        typ: 'access',
      });
    });

    it('检测到旧 Refresh Token 重放时撤销会话', async () => {
      const fixture = await createRefreshFixture();
      prisma.sysUserSession.findFirst.mockResolvedValue({
        ...fixture.session,
        refreshTokenHash: sha256('another-refresh-token'),
      });

      await expect(service.refresh(fixture.refreshToken)).rejects.toThrow(
        '刷新令牌已失效，请重新登录',
      );
      const updateArgs = prisma.sysUserSession.updateMany.mock.calls[0]?.[0] as {
        where: { id: string; revokedAt: null };
        data: { revokedAt: Date };
      };
      expect(updateArgs.where).toEqual({
        id: fixture.sessionId,
        revokedAt: null,
      });
      expect(updateArgs.data.revokedAt).toBeInstanceOf(Date);
    });

    it('并发刷新时只有一个请求成功', async () => {
      const fixture = await createRefreshFixture();
      prisma.sysUserSession.findFirst.mockResolvedValue(fixture.session);
      prisma.sysUser.findFirst.mockResolvedValue({ id: 'u1' });
      prisma.sysUserSession.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.refresh(fixture.refreshToken)).rejects.toThrow(
        '刷新令牌已使用，请重新登录',
      );
    });

    it('无效、过期或类型错误的令牌被拒绝', async () => {
      await expect(service.refresh('x'.repeat(48))).rejects.toThrow('刷新令牌无效或已过期');

      const accessToken = await jwt.signAsync(
        { sub: 'u1', sid: randomUUID(), typ: 'access' },
        { secret: REFRESH_SECRET, expiresIn: 60 },
      );
      await expect(service.refresh(accessToken)).rejects.toThrow(UnauthorizedException);
    });

    it('会话已撤销或过期时拒绝刷新', async () => {
      const fixture = await createRefreshFixture();
      prisma.sysUserSession.findFirst.mockResolvedValue(null);
      await expect(service.refresh(fixture.refreshToken)).rejects.toThrow('登录状态已失效');
    });

    it('用户已停用时撤销会话并拒绝刷新', async () => {
      const fixture = await createRefreshFixture();
      prisma.sysUserSession.findFirst.mockResolvedValue(fixture.session);
      prisma.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.refresh(fixture.refreshToken)).rejects.toThrow('用户不存在或已停用');
      expect(prisma.sysUserSession.updateMany).toHaveBeenCalledWith({
        where: { id: fixture.sessionId, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('logout', () => {
    it('退出登录时撤销当前会话', async () => {
      const result = await service.logout('u1', 's1');
      expect(result).toEqual({ success: true });
      expect(prisma.sysUserSession.updateMany).toHaveBeenCalledWith({
        where: { id: 's1', userId: 'u1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('退出所有设备时按用户批量撤销有效会话', async () => {
      prisma.sysUserSession.updateMany.mockResolvedValue({ count: 3 });
      const result = await service.logoutAll('u1');
      expect(result).toEqual({ success: true, revokedCount: 3 });
      const args = prisma.sysUserSession.updateMany.mock.calls[0]?.[0] as {
        where: { userId: string; revokedAt: null; expiresAt: { gt: Date } };
        data: { revokedAt: Date };
      };
      expect(args.where.userId).toBe('u1');
      expect(args.where.revokedAt).toBeNull();
      expect(args.where.expiresAt.gt).toBeInstanceOf(Date);
      expect(args.data.revokedAt).toBeInstanceOf(Date);
    });
  });
});
