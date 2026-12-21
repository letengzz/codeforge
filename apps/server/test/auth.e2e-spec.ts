import type { INestApplication } from '@nestjs/common';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './support/test-app.js';
import { FakePrisma } from './support/fake-prisma.js';

const PASSWORD = 'Str0ng_Password';
const API = '/api/v1';

interface LoginResult {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: { id: string; username: string; nickname: string | null; email: string };
}

describe('Auth & 基础架构 (e2e)', () => {
  let fake: FakePrisma;
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let closed = false;
  const suffix = Math.random().toString(36).slice(2, 8);

  async function registerUser(username: string) {
    const res = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username,
        password: PASSWORD,
        email: `${username}@example.com`,
        nickname: username,
      });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ code: 0, message: 'success' });
    return res.body.data as {
      id: string;
      username: string;
      nickname: string | null;
      email: string;
    };
  }

  async function loginUser(
    account: string,
    options: { password?: string; userAgent?: string } = {},
  ): Promise<LoginResult> {
    const req = request(server)
      .post(`${API}/auth/login`)
      .send({ account, password: options.password ?? PASSWORD });
    if (options.userAgent) req.set('User-Agent', options.userAgent);
    const res = await req;
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ code: 0, message: 'success' });
    return res.body.data as LoginResult;
  }

  beforeAll(async () => {
    fake = new FakePrisma();
    app = await createTestApp(fake);
    server = app.getHttpServer();
  });

  afterAll(async () => {
    if (!closed) await app.close();
  });

  it('健康检查返回统一结构、安全响应头与受限 CORS', async () => {
    const allowed = await request(server)
      .get(`${API}/health`)
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.body).toMatchObject({
      code: 0,
      message: 'success',
      data: { status: 'ok', service: 'codeforge-api', database: 'ok' },
    });
    expect(typeof allowed.body.timestamp).toBe('number');
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const adminOrigin = await request(server)
      .get(`${API}/health`)
      .set('Origin', 'http://localhost:5174');
    expect(adminOrigin.headers['access-control-allow-origin']).toBe('http://localhost:5174');

    const blocked = await request(server)
      .get(`${API}/health`)
      .set('Origin', 'http://evil.example.com');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('未知路由返回统一错误结构', async () => {
    const res = await request(server).get(`${API}/not-exists`);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      code: 404,
      data: null,
      path: `${API}/not-exists`,
    });
    expect(typeof res.body.message).toBe('string');
  });

  it('注册成功、密码哈希为 Argon2id，重复用户名/邮箱被拒绝', async () => {
    const username = `alice_${suffix}`;
    const res = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username,
        password: PASSWORD,
        email: `  Alice_${suffix}@Example.COM  `,
        nickname: '爱丽丝',
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      username,
      nickname: '爱丽丝',
      email: `alice_${suffix}@example.com`,
    });
    expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
    expect(res.body.data).not.toHaveProperty('passwordHash');

    const stored = fake.tables.sysUser.find((u) => u.username === username);
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(argon2.verify(stored?.passwordHash as string, PASSWORD)).resolves.toBe(true);

    const duplicateUsername = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username,
        password: PASSWORD,
        email: `other_${suffix}@example.com`,
      });
    expect(duplicateUsername.status).toBe(409);
    expect(duplicateUsername.body).toMatchObject({
      code: 409,
      message: '用户名或邮箱已被使用',
      data: null,
    });

    const duplicateEmail = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username: `other_${suffix}`,
        password: PASSWORD,
        email: `alice_${suffix}@example.com`,
      });
    expect(duplicateEmail.status).toBe(409);
    expect(duplicateEmail.body.message).toBe('用户名或邮箱已被使用');
  });

  it('注册接口拒绝未知字段与非法输入', async () => {
    const withRole = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username: `hacker_${suffix}`,
        password: PASSWORD,
        email: `hacker_${suffix}@example.com`,
        roleId: '11111111-1111-4111-8111-111111111111',
      });
    expect(withRole.status).toBe(400);
    expect(withRole.body).toMatchObject({ code: 400, data: null });
    expect(String(withRole.body.message)).toContain('roleId');

    const weakPassword = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username: `weak_${suffix}`,
        password: 'short',
        email: `weak_${suffix}@example.com`,
      });
    expect(weakPassword.status).toBe(400);
    expect(String(weakPassword.body.message)).toContain('password');

    const badEmail = await request(server)
      .post(`${API}/auth/register`)
      .send({
        username: `bademail_${suffix}`,
        password: PASSWORD,
        email: 'not-an-email',
      });
    expect(badEmail.status).toBe(400);
    expect(fake.tables.sysUser.some((u) => u.username === `hacker_${suffix}`)).toBe(false);
  });

  it('错误密码、不存在用户与禁用用户返回相同提示并记录失败审计', async () => {
    const username = `bob_${suffix}`;
    await registerUser(username);

    const wrongPassword = await request(server)
      .post(`${API}/auth/login`)
      .send({ account: username, password: 'Wrong_Password' });
    const ghost = await request(server)
      .post(`${API}/auth/login`)
      .send({ account: `ghost_${suffix}`, password: PASSWORD });

    const stored = fake.tables.sysUser.find((u) => u.username === username);
    if (stored) stored.status = 'DISABLED';
    const disabled = await request(server)
      .post(`${API}/auth/login`)
      .send({ account: username, password: PASSWORD });

    for (const res of [wrongPassword, ghost, disabled]) {
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        code: 401,
        message: '账号或密码错误',
        data: null,
      });
      expect(JSON.stringify(res.body)).not.toContain('token');
    }

    const loginLogs = fake.tables.sysOperationLog.filter(
      (log) =>
        log.action === 'auth:login' &&
        log.result === 'FAILURE' &&
        JSON.stringify(log.detail).includes(username),
    );
    expect(loginLogs.length).toBeGreaterThanOrEqual(2);
    for (const log of fake.tables.sysOperationLog) {
      expect(JSON.stringify(log.detail ?? {})).not.toContain(PASSWORD);
    }
  });

  it('登录签发令牌，me 接口校验 Access Token 与会话', async () => {
    const username = `carol_${suffix}`;
    const user = await registerUser(username);
    const login = await loginUser(username, { userAgent: 'vitest-e2e' });

    expect(login).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: user.id,
        username,
        nickname: username,
        email: `${username}@example.com`,
      },
    });
    expect(JSON.stringify(login)).not.toContain('passwordHash');

    const session = fake.tables.sysUserSession.find((s) => s.userId === user.id);
    expect(session).toBeTruthy();
    expect(session?.refreshTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(session?.refreshTokenHash).not.toBe(login.refreshToken);
    expect(session?.deviceInfo).toMatchObject({ userAgent: 'vitest-e2e' });
    expect(session?.revokedAt).toBeNull();

    const successLog = fake.tables.sysOperationLog.find(
      (log) => log.action === 'auth:login' && log.result === 'SUCCESS' && log.actorId === user.id,
    );
    expect(successLog).toBeTruthy();
    const auditText = JSON.stringify(fake.tables.sysOperationLog);
    expect(auditText).not.toContain(login.accessToken);
    expect(auditText).not.toContain(login.refreshToken);
    expect(auditText).not.toContain(PASSWORD);

    const noToken = await request(server).get(`${API}/auth/me`);
    expect(noToken.status).toBe(401);
    expect(noToken.body).toMatchObject({ code: 401, data: null });

    const me = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${login.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data).toEqual({
      id: user.id,
      username,
      nickname: username,
      email: `${username}@example.com`,
      sessionId: session?.id,
    });

    const refreshAsAccess = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${login.refreshToken}`);
    expect(refreshAsAccess.status).toBe(401);

    const tampered = `${login.accessToken}tampered`;
    const tamperedRes = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedRes.status).toBe(401);
  });

  it('刷新令牌轮换成功后旧 Refresh Token 重放会撤销会话', async () => {
    const username = `dave_${suffix}`;
    await registerUser(username);
    const login = await loginUser(username);

    const refreshed = await request(server)
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: login.refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    const next = refreshed.body.data as LoginResult;
    expect(next.refreshToken).not.toBe(login.refreshToken);
    expect(typeof next.accessToken).toBe('string');
    expect(next.accessToken.length).toBeGreaterThan(20);

    const meAfterRefresh = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${next.accessToken}`);
    expect(meAfterRefresh.status).toBe(200);

    const replay = await request(server)
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: login.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.message).toBe('刷新令牌已失效，请重新登录');

    const meAfterReplay = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${next.accessToken}`);
    expect(meAfterReplay.status).toBe(401);
    expect(meAfterReplay.body.message).toBe('登录状态已失效');

    const refreshAfterReplay = await request(server)
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: next.refreshToken });
    expect(refreshAfterReplay.status).toBe(401);
    expect(refreshAfterReplay.body.message).toBe('登录状态已失效');

    const invalidToken = await request(server)
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: 'x'.repeat(48) });
    expect(invalidToken.status).toBe(401);
    expect(invalidToken.body.message).toBe('刷新令牌无效或已过期');

    const shortToken = await request(server)
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: 'short' });
    expect(shortToken.status).toBe(400);
  });

  it('同一 Refresh Token 并发刷新只有一个请求成功', async () => {
    const username = `erin_${suffix}`;
    await registerUser(username);
    const login = await loginUser(username);

    const [first, second] = await Promise.all([
      request(server).post(`${API}/auth/refresh`).send({ refreshToken: login.refreshToken }),
      request(server).post(`${API}/auth/refresh`).send({ refreshToken: login.refreshToken }),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 401]);
    const failed = first.status === 401 ? first : second;
    expect(failed.body.message).toMatch(/^刷新令牌/);
  });

  it('退出登录撤销当前会话，退出所有设备撤销全部会话', async () => {
    const username = `frank_${suffix}`;
    await registerUser(username);
    const first = await loginUser(username, { userAgent: 'device-1' });
    const second = await loginUser(username, { userAgent: 'device-2' });

    const logout = await request(server)
      .post(`${API}/auth/logout`)
      .set('Authorization', `Bearer ${first.accessToken}`);
    expect(logout.status).toBe(200);
    expect(logout.body.data).toEqual({ success: true });

    const meFirst = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${first.accessToken}`);
    expect(meFirst.status).toBe(401);

    const meSecond = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(meSecond.status).toBe(200);

    const logoutAll = await request(server)
      .post(`${API}/auth/logout-all`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(logoutAll.status).toBe(200);
    expect(logoutAll.body.data).toMatchObject({ success: true });
    expect(logoutAll.body.data.revokedCount).toBeGreaterThanOrEqual(1);

    const meAfterAll = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(meAfterAll.status).toBe(401);
  });

  it('查看登录设备并撤销指定会话', async () => {
    const username = `grace_${suffix}`;
    await registerUser(username);
    const first = await loginUser(username, { userAgent: 'device-a' });
    const second = await loginUser(username, { userAgent: 'device-b' });

    const list = await request(server)
      .get(`${API}/users/sessions`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(list.status).toBe(200);
    const sessions = list.body.data as Array<{
      id: string;
      current: boolean;
      deviceInfo: { userAgent?: string };
    }>;
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((item) => item.current)).toHaveLength(1);
    const currentSession = sessions.find((item) => item.current);
    expect(currentSession?.deviceInfo.userAgent).toBe('device-b');

    const otherSession = sessions.find((item) => !item.current);
    const revoke = await request(server)
      .delete(`${API}/users/sessions/${otherSession?.id}`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(revoke.status).toBe(200);
    expect(revoke.body.data).toEqual({ success: true });

    const meRevoked = await request(server)
      .get(`${API}/auth/me`)
      .set('Authorization', `Bearer ${first.accessToken}`);
    expect(meRevoked.status).toBe(401);

    const listAgain = await request(server)
      .get(`${API}/users/sessions`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(listAgain.body.data).toHaveLength(1);

    const notFound = await request(server)
      .delete(`${API}/users/sessions/11111111-1111-4111-8111-111111111111`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(notFound.status).toBe(404);
    expect(notFound.body.message).toBe('会话不存在或已失效');

    const badId = await request(server)
      .delete(`${API}/users/sessions/not-a-uuid`)
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(badId.status).toBe(400);
  });

  it('应用关闭时释放数据库连接', async () => {
    await app.close();
    closed = true;
    expect(fake.disconnectCount).toBeGreaterThanOrEqual(1);
  });
});
