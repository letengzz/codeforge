import type { INestApplication } from '@nestjs/common';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakePrisma } from './support/fake-prisma.js';
import { createTestApp } from './support/test-app.js';

const PASSWORD = 'Str0ng_Password';
const API = '/api/v1';

const SUPER_ROLE_ID = 'a0000000-0000-4000-8000-000000000001';
const AUDITOR_ROLE_ID = 'a0000000-0000-4000-8000-000000000002';
const CUSTOM_ROLE_ID = 'a0000000-0000-4000-8000-000000000003';
const SCOPE_ROLE_ID = 'a0000000-0000-4000-8000-000000000004';
const SUPER_USER_ID = 'c0000000-0000-4000-8000-000000000001';
const OPERATOR_USER_ID = 'c0000000-0000-4000-8000-000000000002';
const PLAIN_USER_ID = 'c0000000-0000-4000-8000-000000000003';
const MISSING_ID = 'f0000000-0000-4000-8000-000000000999';

const PERMISSION_IDS = {
  dashboardRead: 'b0000000-0000-4000-8000-000000000001',
  userRead: 'b0000000-0000-4000-8000-000000000002',
  userUpdate: 'b0000000-0000-4000-8000-000000000003',
  roleRead: 'b0000000-0000-4000-8000-000000000004',
  roleCreate: 'b0000000-0000-4000-8000-000000000005',
  roleUpdate: 'b0000000-0000-4000-8000-000000000006',
  roleDelete: 'b0000000-0000-4000-8000-000000000007',
  permissionRead: 'b0000000-0000-4000-8000-000000000008',
} as const;

const PERMISSIONS = [
  {
    id: PERMISSION_IDS.dashboardRead,
    code: 'admin:dashboard:read',
    name: '管理首页',
    type: 'MENU',
    path: '/admin/dashboard',
    method: null,
    sort: 1,
  },
  {
    id: PERMISSION_IDS.userRead,
    code: 'admin:user:read',
    name: '用户管理',
    type: 'MENU',
    path: '/admin/users',
    method: null,
    sort: 2,
  },
  {
    id: PERMISSION_IDS.userUpdate,
    code: 'admin:user:update',
    name: '编辑用户',
    type: 'API',
    path: '/api/v1/admin/users/:id',
    method: 'PATCH',
    sort: 0,
  },
  {
    id: PERMISSION_IDS.roleRead,
    code: 'admin:role:read',
    name: '角色管理',
    type: 'MENU',
    path: '/admin/roles',
    method: null,
    sort: 3,
  },
  {
    id: PERMISSION_IDS.roleCreate,
    code: 'admin:role:create',
    name: '创建角色',
    type: 'API',
    path: null,
    method: null,
    sort: 0,
  },
  {
    id: PERMISSION_IDS.roleUpdate,
    code: 'admin:role:update',
    name: '编辑角色',
    type: 'API',
    path: '/api/v1/admin/roles/:id',
    method: 'PATCH',
    sort: 0,
  },
  {
    id: PERMISSION_IDS.roleDelete,
    code: 'admin:role:delete',
    name: '删除角色',
    type: 'API',
    path: null,
    method: null,
    sort: 0,
  },
  {
    id: PERMISSION_IDS.permissionRead,
    code: 'admin:permission:read',
    name: '权限管理',
    type: 'MENU',
    path: '/admin/permissions',
    method: null,
    sort: 4,
  },
];

describe('RBAC 权限系统 (e2e)', () => {
  let fake: FakePrisma;
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let superToken = '';
  let operatorToken = '';
  let plainToken = '';
  let createdRoleId = '';
  let createdRoleCode = '';
  const suffix = Math.random().toString(36).slice(2, 8);

  async function login(account: string, password = PASSWORD): Promise<string> {
    const res = await request(server).post(`${API}/auth/login`).send({ account, password });
    expect(res.status).toBe(200);
    return (res.body.data as { accessToken: string }).accessToken;
  }

  beforeAll(async () => {
    fake = new FakePrisma();
    const passwordHash = await argon2.hash(PASSWORD, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    for (const permission of PERMISSIONS) {
      fake.insert('sysPermission', permission);
    }

    fake.insert('sysRole', {
      id: SUPER_ROLE_ID,
      name: '超级管理员',
      code: 'SUPER_ADMIN',
      description: '平台最高管理角色',
      status: true,
    });
    fake.insert('sysRole', {
      id: AUDITOR_ROLE_ID,
      name: '审计员',
      code: 'AUDITOR',
      description: '可查看角色并编辑用户',
      status: true,
    });
    fake.insert('sysRole', {
      id: CUSTOM_ROLE_ID,
      name: '内容管理员',
      code: 'CONTENT_ADMIN',
      description: null,
      status: true,
    });
    fake.insert('sysRole', {
      id: SCOPE_ROLE_ID,
      name: '范围测试角色',
      code: 'SCOPE_TEST',
      description: null,
      status: true,
    });

    for (const permission of PERMISSIONS) {
      fake.insert('sysRolePermission', {
        roleId: SUPER_ROLE_ID,
        permissionId: permission.id,
      });
    }
    for (const permissionId of [
      PERMISSION_IDS.userRead,
      PERMISSION_IDS.userUpdate,
      PERMISSION_IDS.roleRead,
      PERMISSION_IDS.roleUpdate,
    ]) {
      fake.insert('sysRolePermission', {
        roleId: AUDITOR_ROLE_ID,
        permissionId,
      });
    }
    fake.insert('sysRolePermission', {
      roleId: SCOPE_ROLE_ID,
      permissionId: PERMISSION_IDS.roleDelete,
    });

    fake.insert('sysUser', {
      id: SUPER_USER_ID,
      username: `root_${suffix}`,
      email: `root_${suffix}@example.com`,
      passwordHash,
      nickname: '超级管理员',
      status: 'ACTIVE',
    });
    fake.insert('sysUser', {
      id: OPERATOR_USER_ID,
      username: `operator_${suffix}`,
      email: `operator_${suffix}@example.com`,
      passwordHash,
      nickname: '运营管理员',
      status: 'ACTIVE',
    });
    fake.insert('sysUser', {
      id: PLAIN_USER_ID,
      username: `plain_${suffix}`,
      email: `plain_${suffix}@example.com`,
      passwordHash,
      nickname: '普通用户',
      status: 'ACTIVE',
    });

    fake.insert('sysUserRole', {
      userId: SUPER_USER_ID,
      roleId: SUPER_ROLE_ID,
    });
    fake.insert('sysUserRole', {
      userId: OPERATOR_USER_ID,
      roleId: AUDITOR_ROLE_ID,
    });

    app = await createTestApp(fake);
    server = app.getHttpServer();

    superToken = await login(`root_${suffix}`);
    operatorToken = await login(`operator_${suffix}`);
    plainToken = await login(`plain_${suffix}`);
  });

  afterAll(async () => {
    await app.close();
  });

  it('未登录返回 401，无权限用户返回 403，无角色用户权限为空', async () => {
    const noToken = await request(server).get(`${API}/admin/roles`);
    expect(noToken.status).toBe(401);
    expect(noToken.body).toMatchObject({ code: 401, data: null });

    const forbidden = await request(server)
      .get(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${plainToken}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toMatchObject({
      code: 403,
      message: '无权执行此操作',
      data: null,
    });

    const myPermissions = await request(server)
      .get(`${API}/admin/me/permissions`)
      .set('Authorization', `Bearer ${plainToken}`);
    expect(myPermissions.status).toBe(200);
    expect(myPermissions.body.data).toEqual({ permissions: [], menus: [] });
  });

  it('具备权限的管理员可访问管理接口，权限变更立即生效', async () => {
    const list = await request(server)
      .get(`${API}/admin/roles?page=1&pageSize=10`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toMatchObject({ page: 1, pageSize: 10 });
    expect(list.body.data.total).toBeGreaterThanOrEqual(4);
    const roles = list.body.data.list as Array<{
      id: string;
      code: string;
      isSystem: boolean;
      userCount: number;
      permissionCount: number;
    }>;
    expect(roles.find((role) => role.code === 'SUPER_ADMIN')).toMatchObject({
      isSystem: true,
      userCount: 1,
      permissionCount: 8,
    });

    const detail = await request(server)
      .get(`${API}/admin/roles/${AUDITOR_ROLE_ID}`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(detail.status).toBe(200);
    expect(
      (detail.body.data.permissions as Array<{ code: string }>).map((item) => item.code),
    ).toContain('admin:role:read');

    const permissionsDenied = await request(server)
      .get(`${API}/admin/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(permissionsDenied.status).toBe(403);

    // 立即生效：为审计员角色追加权限后，无需重新登录即可访问。
    fake.insert('sysRolePermission', {
      roleId: AUDITOR_ROLE_ID,
      permissionId: PERMISSION_IDS.permissionRead,
    });
    const permissionsAllowed = await request(server)
      .get(`${API}/admin/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(permissionsAllowed.status).toBe(200);
    expect(permissionsAllowed.body.data).toHaveLength(PERMISSIONS.length);
  });

  it('登录用户查询自身权限与菜单', async () => {
    const superRes = await request(server)
      .get(`${API}/admin/me/permissions`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(superRes.status).toBe(200);
    expect(superRes.body.data.permissions).toEqual(
      expect.arrayContaining([
        'admin:dashboard:read',
        'admin:user:read',
        'admin:role:read',
        'admin:permission:read',
        'admin:role:delete',
      ]),
    );
    expect(superRes.body.data.menus).toEqual([
      {
        name: '管理首页',
        path: '/admin/dashboard',
        permission: 'admin:dashboard:read',
      },
      {
        name: '用户管理',
        path: '/admin/users',
        permission: 'admin:user:read',
      },
      {
        name: '角色管理',
        path: '/admin/roles',
        permission: 'admin:role:read',
      },
      {
        name: '权限管理',
        path: '/admin/permissions',
        permission: 'admin:permission:read',
      },
    ]);

    const operatorRes = await request(server)
      .get(`${API}/admin/me/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(operatorRes.status).toBe(200);
    expect(operatorRes.body.data.permissions).toEqual(
      expect.arrayContaining([
        'admin:role:read',
        'admin:role:update',
        'admin:user:read',
        'admin:user:update',
        'admin:permission:read',
      ]),
    );
    expect(operatorRes.body.data.permissions).not.toContain('admin:role:delete');
    expect(
      (operatorRes.body.data.menus as Array<{ permission: string }>).map((item) => item.permission),
    ).toEqual(['admin:user:read', 'admin:role:read', 'admin:permission:read']);
  });

  it('创建角色：权限校验、编码唯一与未知字段拒绝', async () => {
    const denied = await request(server)
      .post(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ name: '无权限创建', code: 'NO_PERMISSION' });
    expect(denied.status).toBe(403);

    createdRoleCode = `CONTENT_${suffix.toUpperCase()}`;
    const created = await request(server)
      .post(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: '内容管理员',
        code: createdRoleCode,
        description: '负责内容审核',
      });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: '内容管理员',
      code: createdRoleCode,
      description: '负责内容审核',
      isSystem: false,
    });
    createdRoleId = (created.body.data as { id: string }).id;

    const duplicate = await request(server)
      .post(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: '重复角色', code: createdRoleCode });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.message).toBe('角色编码已存在');

    const invalidCode = await request(server)
      .post(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: '非法编码', code: 'lower_case' });
    expect(invalidCode.status).toBe(400);
    expect(String(invalidCode.body.message)).toContain('角色编码');

    const extraField = await request(server)
      .post(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: '提权角色',
        code: 'ESCALATE_ROLE',
        isSystem: true,
      });
    expect(extraField.status).toBe(400);
    expect(String(extraField.body.message)).toContain('isSystem');

    const auditLog = fake.tables.sysOperationLog.find(
      (log) => log.action === 'role:create' && log.resourceId === createdRoleId,
    );
    expect(auditLog).toBeTruthy();
    expect(auditLog?.result).toBe('SUCCESS');
  });

  it('更新角色并保护系统内置角色', async () => {
    const updated = await request(server)
      .patch(`${API}/admin/roles/${createdRoleId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: '内容管理员（新）', description: '更新后的描述' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      name: '内容管理员（新）',
      description: '更新后的描述',
    });

    const disabled = await request(server)
      .patch(`${API}/admin/roles/${createdRoleId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data.status).toBe(false);

    const enableBack = await request(server)
      .patch(`${API}/admin/roles/${createdRoleId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: true });
    expect(enableBack.body.data.status).toBe(true);

    const disableSystem = await request(server)
      .patch(`${API}/admin/roles/${SUPER_ROLE_ID}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: false });
    expect(disableSystem.status).toBe(400);
    expect(disableSystem.body.message).toBe('系统内置角色不允许停用');

    const renameSystem = await request(server)
      .patch(`${API}/admin/roles/${SUPER_ROLE_ID}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ code: 'ROOT' });
    expect(renameSystem.status).toBe(400);
    expect(renameSystem.body.message).toBe('系统内置角色不允许修改编码');

    const missing = await request(server)
      .patch(`${API}/admin/roles/${MISSING_ID}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ name: '不存在' });
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('角色不存在');

    const auditLogs = fake.tables.sysOperationLog.filter(
      (log) => log.action === 'role:update' && log.resourceId === createdRoleId,
    );
    expect(auditLogs.length).toBeGreaterThanOrEqual(2);
  });

  it('设置角色权限：校验权限存在、阻止越权授予与修改超级管理员角色', async () => {
    const assigned = await request(server)
      .put(`${API}/admin/roles/${createdRoleId}/permissions`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        permissionIds: [PERMISSION_IDS.permissionRead, PERMISSION_IDS.roleRead],
      });
    expect(assigned.status).toBe(200);
    expect(
      (assigned.body.data.permissions as Array<{ code: string }>).map((item) => item.code),
    ).toEqual(['admin:role:read', 'admin:permission:read']);

    const missingPermission = await request(server)
      .put(`${API}/admin/roles/${createdRoleId}/permissions`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ permissionIds: [MISSING_ID] });
    expect(missingPermission.status).toBe(400);
    expect(missingPermission.body.message).toBe('包含不存在的权限');

    const invalidPayload = await request(server)
      .put(`${API}/admin/roles/${createdRoleId}/permissions`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ permissionIds: 'not-an-array' });
    expect(invalidPayload.status).toBe(400);

    const operatorAllowed = await request(server)
      .put(`${API}/admin/roles/${createdRoleId}/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ permissionIds: [PERMISSION_IDS.roleRead] });
    expect(operatorAllowed.status).toBe(200);

    const overreach = await request(server)
      .put(`${API}/admin/roles/${createdRoleId}/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ permissionIds: [PERMISSION_IDS.roleDelete] });
    expect(overreach.status).toBe(403);
    expect(overreach.body.message).toBe('不能授予超出自身权限范围的权限');

    const modifySuperRole = await request(server)
      .put(`${API}/admin/roles/${SUPER_ROLE_ID}/permissions`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ permissionIds: [] });
    expect(modifySuperRole.status).toBe(403);
    expect(modifySuperRole.body.message).toBe('只有超级管理员可以修改超级管理员角色');

    const auditLog = fake.tables.sysOperationLog.find(
      (log) => log.action === 'role:update-permissions' && log.resourceId === createdRoleId,
    );
    expect(auditLog).toBeTruthy();
  });

  it('分配用户角色：立即生效、保护最后超级管理员并限制普通管理员', async () => {
    const assign = await request(server)
      .put(`${API}/admin/users/${PLAIN_USER_ID}/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleIds: [createdRoleId] });
    expect(assign.status).toBe(200);
    expect(assign.body.data).toMatchObject({
      userId: PLAIN_USER_ID,
      roles: [{ id: createdRoleId, code: createdRoleCode }],
    });

    const plainCanRead = await request(server)
      .get(`${API}/admin/roles`)
      .set('Authorization', `Bearer ${plainToken}`);
    expect(plainCanRead.status).toBe(200);

    const extraField = await request(server)
      .put(`${API}/admin/users/${PLAIN_USER_ID}/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleIds: [createdRoleId], isAdmin: true });
    expect(extraField.status).toBe(400);
    expect(String(extraField.body.message)).toContain('isAdmin');

    const removeLastSuper = await request(server)
      .put(`${API}/admin/users/${SUPER_USER_ID}/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleIds: [] });
    expect(removeLastSuper.status).toBe(400);
    expect(removeLastSuper.body.message).toBe('不能移除最后一个超级管理员');

    const keepSuper = await request(server)
      .put(`${API}/admin/users/${SUPER_USER_ID}/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleIds: [SUPER_ROLE_ID] });
    expect(keepSuper.status).toBe(200);

    const grantSuper = await request(server)
      .put(`${API}/admin/users/${PLAIN_USER_ID}/roles`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ roleIds: [SUPER_ROLE_ID] });
    expect(grantSuper.status).toBe(403);
    expect(grantSuper.body.message).toBe('只有超级管理员可以授予超级管理员角色');

    const modifySelf = await request(server)
      .put(`${API}/admin/users/${OPERATOR_USER_ID}/roles`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ roleIds: [] });
    expect(modifySelf.status).toBe(403);
    expect(modifySelf.body.message).toBe('不能修改自己的角色');

    const grantOverreach = await request(server)
      .put(`${API}/admin/users/${PLAIN_USER_ID}/roles`)
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ roleIds: [SCOPE_ROLE_ID] });
    expect(grantOverreach.status).toBe(403);
    expect(grantOverreach.body.message).toBe('不能授予超出自身权限范围的权限');

    const reassign = await request(server)
      .put(`${API}/admin/users/${PLAIN_USER_ID}/roles`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ roleIds: [SCOPE_ROLE_ID] });
    expect(reassign.status).toBe(200);
    expect(reassign.body.data.roles).toEqual([
      { id: SCOPE_ROLE_ID, code: 'SCOPE_TEST', name: '范围测试角色' },
    ]);

    const auditLog = fake.tables.sysOperationLog.find(
      (log) =>
        log.action === 'user:assign-roles' &&
        log.resourceType === 'user' &&
        log.resourceId === PLAIN_USER_ID,
    );
    expect(auditLog).toBeTruthy();
  });

  it('删除角色：禁止删除系统角色与仍有关联用户的角色', async () => {
    const deleteSystem = await request(server)
      .delete(`${API}/admin/roles/${SUPER_ROLE_ID}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(deleteSystem.status).toBe(400);
    expect(deleteSystem.body.message).toBe('系统内置角色不允许删除');

    const deleteInUse = await request(server)
      .delete(`${API}/admin/roles/${SCOPE_ROLE_ID}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(deleteInUse.status).toBe(400);
    expect(deleteInUse.body.message).toBe('该角色仍有关联用户，无法删除');

    const deleted = await request(server)
      .delete(`${API}/admin/roles/${createdRoleId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toEqual({ success: true });

    const deleteAgain = await request(server)
      .delete(`${API}/admin/roles/${createdRoleId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(deleteAgain.status).toBe(404);

    const auditLog = fake.tables.sysOperationLog.find(
      (log) => log.action === 'role:delete' && log.resourceId === createdRoleId,
    );
    expect(auditLog).toBeTruthy();
  });

  it('登录失败与管理操作均写入审计日志且不包含敏感信息', async () => {
    const failed = await request(server)
      .post(`${API}/auth/login`)
      .send({ account: `root_${suffix}`, password: 'Wrong_Password' });
    expect(failed.status).toBe(401);

    const actions = new Set(fake.tables.sysOperationLog.map((log) => log.action as string));
    expect(actions.has('auth:login')).toBe(true);
    expect(actions.has('role:create')).toBe(true);
    expect(actions.has('role:update')).toBe(true);
    expect(actions.has('role:update-permissions')).toBe(true);
    expect(actions.has('role:delete')).toBe(true);
    expect(actions.has('user:assign-roles')).toBe(true);

    const allLogs = JSON.stringify(fake.tables.sysOperationLog);
    expect(allLogs).not.toContain(PASSWORD);
    expect(allLogs).not.toContain(superToken);
    expect(allLogs).not.toContain(operatorToken);
    expect(allLogs).not.toContain(plainToken);
  });
});
