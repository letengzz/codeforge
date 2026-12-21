import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { RoleService } from './role.service.js';

const ROLE_ID = '11111111-1111-4111-8111-111111111111';
const PERMISSION_ID = '22222222-2222-4222-8222-222222222222';

const actor = { actorId: '99999999-9999-4999-8999-999999999999' };

describe('RoleService', () => {
  let prisma: {
    sysRole: {
      findUnique: Mock;
      findMany: Mock;
      count: Mock;
      create: Mock;
      update: Mock;
      delete: Mock;
    };
    sysPermission: { findMany: Mock };
    sysUserRole: { findMany: Mock };
    sysRolePermission: {
      findMany: Mock;
      deleteMany: Mock;
      createMany: Mock;
    };
    $transaction: Mock;
  };
  let audit: { record: Mock };
  let service: RoleService;

  beforeEach(() => {
    prisma = {
      sysRole: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      sysPermission: { findMany: vi.fn() },
      sysUserRole: { findMany: vi.fn() },
      sysRolePermission: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(
      async (
        callback: (tx: {
          sysRolePermission: {
            deleteMany: Mock;
            createMany: Mock;
          };
        }) => Promise<unknown>,
      ) =>
        callback({
          sysRolePermission: {
            deleteMany: prisma.sysRolePermission.deleteMany,
            createMany: prisma.sysRolePermission.createMany,
          },
        }),
    );
    audit = { record: vi.fn().mockResolvedValue(undefined) };
    service = new RoleService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  describe('list', () => {
    it('返回分页结构与统计信息', async () => {
      prisma.sysRole.findMany.mockResolvedValue([
        {
          id: ROLE_ID,
          name: '超级管理员',
          code: 'SUPER_ADMIN',
          description: '平台最高管理角色',
          status: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          _count: { users: 1, permissions: 25 },
        },
      ]);
      prisma.sysRole.count.mockResolvedValue(1);

      const result = await service.list({ page: 1, pageSize: 20 });

      expect(result).toMatchObject({
        total: 1,
        page: 1,
        pageSize: 20,
      });
      expect(result.list[0]).toMatchObject({
        id: ROLE_ID,
        isSystem: true,
        userCount: 1,
        permissionCount: 25,
      });
      expect(prisma.sysRole.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
    });
  });

  describe('create', () => {
    it('角色编码重复时抛出 409', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({ id: ROLE_ID });
      await expect(service.create({ name: '审计员', code: 'AUDITOR' }, actor)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.sysRole.create).not.toHaveBeenCalled();
    });

    it('创建成功并写入审计日志', async () => {
      prisma.sysRole.findUnique.mockResolvedValue(null);
      prisma.sysRole.create.mockResolvedValue({
        id: ROLE_ID,
        name: '审计员',
        code: 'AUDITOR',
        description: null,
        status: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.create({ name: ' 审计员 ', code: 'AUDITOR' }, actor);

      expect(result).toMatchObject({ code: 'AUDITOR', isSystem: false });
      expect(prisma.sysRole.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            code: 'AUDITOR',
            name: '审计员',
            status: true,
          }),
        }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: actor.actorId,
          action: 'role:create',
          resourceType: 'role',
          resourceId: ROLE_ID,
        }),
      );
    });
  });

  describe('update', () => {
    it('系统内置角色不允许停用或修改编码', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        name: '超级管理员',
        code: 'SUPER_ADMIN',
        description: null,
        status: true,
      });

      await expect(service.update(ROLE_ID, { status: false }, actor)).rejects.toThrow(
        '系统内置角色不允许停用',
      );
      await expect(service.update(ROLE_ID, { code: 'ROOT' }, actor)).rejects.toThrow(
        '系统内置角色不允许修改编码',
      );
      expect(prisma.sysRole.update).not.toHaveBeenCalled();
    });

    it('角色不存在时抛出 404', async () => {
      prisma.sysRole.findUnique.mockResolvedValue(null);
      await expect(service.update(ROLE_ID, { name: '新名称' }, actor)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('更新成功并记录变更前后数据', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        name: '审计员',
        code: 'AUDITOR',
        description: null,
        status: true,
      });
      prisma.sysRole.update.mockResolvedValue({
        id: ROLE_ID,
        name: '高级审计员',
        code: 'AUDITOR',
        description: '只读审计',
        status: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.update(
        ROLE_ID,
        { name: '高级审计员', description: '只读审计', status: false },
        actor,
      );

      expect(result).toMatchObject({
        name: '高级审计员',
        status: false,
        isSystem: false,
      });
      const auditArgs = audit.record.mock.calls[0]?.[0] as {
        action: string;
        detail: { before: { name: string }; after: { name: string } };
      };
      expect(auditArgs.action).toBe('role:update');
      expect(auditArgs.detail.before.name).toBe('审计员');
      expect(auditArgs.detail.after.name).toBe('高级审计员');
    });
  });

  describe('remove', () => {
    it('禁止删除系统内置角色', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'SUPER_ADMIN',
        name: '超级管理员',
        _count: { users: 0 },
      });
      await expect(service.remove(ROLE_ID, actor)).rejects.toThrow('系统内置角色不允许删除');
      expect(prisma.sysRole.delete).not.toHaveBeenCalled();
    });

    it('角色仍有关联用户时禁止删除', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'AUDITOR',
        name: '审计员',
        _count: { users: 2 },
      });
      await expect(service.remove(ROLE_ID, actor)).rejects.toThrow('该角色仍有关联用户，无法删除');
      expect(prisma.sysRole.delete).not.toHaveBeenCalled();
    });

    it('删除成功并记录审计日志', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'AUDITOR',
        name: '审计员',
        _count: { users: 0 },
      });
      prisma.sysRole.delete.mockResolvedValue({ id: ROLE_ID });

      await expect(service.remove(ROLE_ID, actor)).resolves.toEqual({
        success: true,
      });
      expect(prisma.sysRole.delete).toHaveBeenCalledWith({
        where: { id: ROLE_ID },
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'role:delete',
          resourceId: ROLE_ID,
        }),
      );
    });
  });

  describe('updatePermissions', () => {
    const superAdminAssignments = [
      {
        role: { code: 'SUPER_ADMIN', status: true, permissions: [] },
      },
    ];

    function mockUpdatedRole() {
      return {
        id: ROLE_ID,
        name: '审计员',
        code: 'AUDITOR',
        description: null,
        status: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        permissions: [
          {
            permission: {
              id: PERMISSION_ID,
              name: '角色管理',
              code: 'admin:role:read',
              type: 'MENU',
              path: '/admin/roles',
              method: null,
              sort: 3,
            },
          },
        ],
        _count: { users: 0 },
      };
    }

    it('角色不存在时抛出 404', async () => {
      prisma.sysRole.findUnique.mockResolvedValue(null);
      await expect(
        service.updatePermissions(ROLE_ID, { permissionIds: [] }, actor),
      ).rejects.toThrow(NotFoundException);
    });

    it('包含不存在的权限时抛出 400', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'AUDITOR',
      });
      prisma.sysPermission.findMany.mockResolvedValue([
        { id: PERMISSION_ID, code: 'admin:role:read' },
      ]);
      await expect(
        service.updatePermissions(
          ROLE_ID,
          { permissionIds: [PERMISSION_ID, '33333333-3333-4333-8333-333333333333'] },
          actor,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('普通管理员不能授予超出自身范围的权限', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'AUDITOR',
      });
      prisma.sysPermission.findMany.mockResolvedValue([
        { id: PERMISSION_ID, code: 'admin:role:delete' },
      ]);
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [{ permission: { code: 'admin:role:read' } }],
          },
        },
      ]);

      await expect(
        service.updatePermissions(ROLE_ID, { permissionIds: [PERMISSION_ID] }, actor),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('普通管理员不能修改超级管理员角色的权限', async () => {
      prisma.sysRole.findUnique.mockResolvedValue({
        id: ROLE_ID,
        code: 'SUPER_ADMIN',
      });
      prisma.sysPermission.findMany.mockResolvedValue([]);
      prisma.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            code: 'AUDITOR',
            status: true,
            permissions: [],
          },
        },
      ]);

      await expect(
        service.updatePermissions(ROLE_ID, { permissionIds: [] }, actor),
      ).rejects.toThrow('只有超级管理员可以修改超级管理员角色');
    });

    it('超级管理员设置角色权限并记录审计日志', async () => {
      prisma.sysRole.findUnique
        .mockResolvedValueOnce({ id: ROLE_ID, code: 'AUDITOR' })
        .mockResolvedValueOnce(mockUpdatedRole());
      prisma.sysPermission.findMany.mockResolvedValue([
        { id: PERMISSION_ID, code: 'admin:role:read' },
      ]);
      prisma.sysUserRole.findMany.mockResolvedValue(superAdminAssignments);
      prisma.sysRolePermission.findMany.mockResolvedValue([
        { permission: { code: 'admin:role:read' } },
        { permission: { code: 'admin:role:create' } },
      ]);
      prisma.sysRolePermission.deleteMany.mockResolvedValue({ count: 2 });
      prisma.sysRolePermission.createMany.mockResolvedValue({ count: 1 });

      const result = await service.updatePermissions(
        ROLE_ID,
        { permissionIds: [PERMISSION_ID, PERMISSION_ID] },
        actor,
      );

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.sysRolePermission.deleteMany).toHaveBeenCalledWith({
        where: { roleId: ROLE_ID },
      });
      expect(prisma.sysRolePermission.createMany).toHaveBeenCalledWith({
        data: [{ roleId: ROLE_ID, permissionId: PERMISSION_ID }],
      });
      expect(result.permissions.map((item) => item.code)).toEqual(['admin:role:read']);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'role:update-permissions',
          resourceId: ROLE_ID,
          detail: {
            roleCode: 'AUDITOR',
            before: ['admin:role:create', 'admin:role:read'],
            after: ['admin:role:read'],
          },
        }),
      );
    });
  });
});
