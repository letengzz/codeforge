import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { AdminService } from './admin.service.js';

const TARGET_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUPER_ROLE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CUSTOM_ROLE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ACTOR_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const superAssignment = {
  role: { code: 'SUPER_ADMIN', status: true, permissions: [] },
};

describe('AdminService', () => {
  let prisma: {
    sysUserRole: {
      findMany: Mock;
      deleteMany: Mock;
      createMany: Mock;
    };
    sysPermission: { findMany: Mock };
    sysUser: { findFirst: Mock };
    sysRole: { findMany: Mock; findUnique: Mock };
    $transaction: Mock;
  };
  let audit: { record: Mock };
  let service: AdminService;

  beforeEach(() => {
    prisma = {
      sysUserRole: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
      sysPermission: { findMany: vi.fn() },
      sysUser: { findFirst: vi.fn() },
      sysRole: { findMany: vi.fn(), findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(
      async (
        callback: (tx: { sysUserRole: { deleteMany: Mock; createMany: Mock } }) => Promise<unknown>,
      ) =>
        callback({
          sysUserRole: {
            deleteMany: prisma.sysUserRole.deleteMany,
            createMany: prisma.sysUserRole.createMany,
          },
        }),
    );
    audit = { record: vi.fn().mockResolvedValue(undefined) };
    service = new AdminService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
  });

  describe('getMyPermissions', () => {
    it('SUPER_ADMIN 获得全部权限与菜单', async () => {
      prisma.sysUserRole.findMany.mockResolvedValue([superAssignment]);
      prisma.sysPermission.findMany.mockResolvedValue([
        {
          code: 'admin:dashboard:read',
          name: '管理首页',
          type: 'MENU',
          path: '/admin/dashboard',
          sort: 1,
        },
        {
          code: 'admin:user:read',
          name: '用户管理',
          type: 'MENU',
          path: '/admin/users',
          sort: 2,
        },
        {
          code: 'admin:user:create',
          name: '创建用户',
          type: 'API',
          path: null,
          sort: 0,
        },
      ]);

      const result = await service.getMyPermissions(ACTOR_ID);

      expect(result.permissions).toEqual([
        'admin:dashboard:read',
        'admin:user:read',
        'admin:user:create',
      ]);
      expect(result.menus).toEqual([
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
      ]);
    });

    it('普通角色仅返回启用角色授予的权限，并按 sort 排序', async () => {
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [
              {
                permission: {
                  code: 'admin:role:read',
                  name: '角色管理',
                  type: 'MENU',
                  path: '/admin/roles',
                  sort: 3,
                },
              },
              {
                permission: {
                  code: 'admin:role:delete',
                  name: '删除角色',
                  type: 'API',
                  path: null,
                  sort: 0,
                },
              },
            ],
          },
        },
        {
          role: {
            code: 'DISABLED_ROLE',
            status: false,
            permissions: [
              {
                permission: {
                  code: 'admin:system:update',
                  name: '修改系统配置',
                  type: 'API',
                  path: null,
                  sort: 0,
                },
              },
            ],
          },
        },
        {
          role: {
            code: 'EMPTY_ROLE',
            status: true,
            permissions: [],
          },
        },
      ]);

      const result = await service.getMyPermissions(ACTOR_ID);

      expect(prisma.sysPermission.findMany).not.toHaveBeenCalled();
      expect(result.permissions).toEqual(['admin:role:delete', 'admin:role:read']);
      expect(result.menus).toEqual([
        {
          name: '角色管理',
          path: '/admin/roles',
          permission: 'admin:role:read',
        },
      ]);
    });

    it('没有任何角色时返回空权限与空菜单', async () => {
      prisma.sysUserRole.findMany.mockResolvedValue([]);
      await expect(service.getMyPermissions(TARGET_ID)).resolves.toEqual({
        permissions: [],
        menus: [],
      });
    });
  });

  describe('updateUserRoles', () => {
    it('用户不存在时抛出 404', async () => {
      prisma.sysUser.findFirst.mockResolvedValue(null);
      await expect(
        service.updateUserRoles(TARGET_ID, { roleIds: [] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow(NotFoundException);
    });

    it('包含不存在的角色时抛出 400', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: TARGET_ID,
        username: 'alice',
      });
      prisma.sysRole.findMany.mockResolvedValue([]);
      await expect(
        service.updateUserRoles(TARGET_ID, { roleIds: [CUSTOM_ROLE_ID] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow(BadRequestException);
    });

    it('不能移除最后一个超级管理员', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: TARGET_ID,
        username: 'admin',
      });
      prisma.sysUserRole.findMany
        .mockResolvedValueOnce([superAssignment])
        .mockResolvedValueOnce([{ roleId: SUPER_ROLE_ID, role: { code: 'SUPER_ADMIN' } }])
        .mockResolvedValueOnce([
          { userId: TARGET_ID, user: { status: 'ACTIVE', deletedAt: null } },
        ]);
      prisma.sysRole.findUnique.mockResolvedValue({ id: SUPER_ROLE_ID });

      await expect(
        service.updateUserRoles(TARGET_ID, { roleIds: [] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow('不能移除最后一个超级管理员');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('普通管理员不能修改自己的角色', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: ACTOR_ID,
        username: 'operator',
      });
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [{ permission: { code: 'admin:user:update' } }],
          },
        },
      ]);

      await expect(
        service.updateUserRoles(ACTOR_ID, { roleIds: [] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow('不能修改自己的角色');
    });

    it('普通管理员不能授予超级管理员角色', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: TARGET_ID,
        username: 'alice',
      });
      prisma.sysRole.findMany.mockResolvedValue([
        {
          id: SUPER_ROLE_ID,
          code: 'SUPER_ADMIN',
          name: '超级管理员',
          permissions: [],
        },
      ]);
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [{ permission: { code: 'admin:user:update' } }],
          },
        },
      ]);

      await expect(
        service.updateUserRoles(TARGET_ID, { roleIds: [SUPER_ROLE_ID] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow('只有超级管理员可以授予超级管理员角色');
    });

    it('普通管理员不能授予超出自身范围的权限', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: TARGET_ID,
        username: 'alice',
      });
      prisma.sysRole.findMany.mockResolvedValue([
        {
          id: CUSTOM_ROLE_ID,
          code: 'CONTENT_ADMIN',
          name: '内容管理员',
          permissions: [{ permission: { code: 'admin:role:delete' } }],
        },
      ]);
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [{ permission: { code: 'admin:user:update' } }],
          },
        },
      ]);

      await expect(
        service.updateUserRoles(TARGET_ID, { roleIds: [CUSTOM_ROLE_ID] }, { actorId: ACTOR_ID }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('超级管理员分配角色成功并记录审计日志', async () => {
      prisma.sysUser.findFirst.mockResolvedValue({
        id: TARGET_ID,
        username: 'alice',
      });
      prisma.sysRole.findMany.mockResolvedValue([
        {
          id: CUSTOM_ROLE_ID,
          code: 'CONTENT_ADMIN',
          name: '内容管理员',
          permissions: [],
        },
      ]);
      prisma.sysUserRole.findMany
        .mockResolvedValueOnce([superAssignment])
        .mockResolvedValueOnce([]);
      prisma.sysUserRole.deleteMany.mockResolvedValue({ count: 0 });
      prisma.sysUserRole.createMany.mockResolvedValue({ count: 1 });

      const result = await service.updateUserRoles(
        TARGET_ID,
        { roleIds: [CUSTOM_ROLE_ID, CUSTOM_ROLE_ID] },
        { actorId: ACTOR_ID },
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.sysUserRole.deleteMany).toHaveBeenCalledWith({
        where: { userId: TARGET_ID },
      });
      expect(prisma.sysUserRole.createMany).toHaveBeenCalledWith({
        data: [{ userId: TARGET_ID, roleId: CUSTOM_ROLE_ID }],
      });
      expect(result).toEqual({
        userId: TARGET_ID,
        roles: [
          {
            id: CUSTOM_ROLE_ID,
            code: 'CONTENT_ADMIN',
            name: '内容管理员',
          },
        ],
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: ACTOR_ID,
          action: 'user:assign-roles',
          resourceType: 'user',
          resourceId: TARGET_ID,
          detail: expect.objectContaining({
            username: 'alice',
            beforeRoleIds: [],
            afterRoleIds: [CUSTOM_ROLE_ID],
            afterRoleCodes: ['CONTENT_ADMIN'],
          }),
        }),
      );
    });
  });
});
