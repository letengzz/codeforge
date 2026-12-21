import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { PermissionsGuard } from './permissions.guard.js';

class DummyController {}

function createContext(user?: { id: string }): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => DummyController,
    getClass: () => DummyController,
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  let getAllAndOverride: ReturnType<typeof vi.fn>;
  let findMany: ReturnType<typeof vi.fn>;
  let guard: PermissionsGuard;

  beforeEach(() => {
    getAllAndOverride = vi.fn();
    findMany = vi.fn();
    guard = new PermissionsGuard(
      { getAllAndOverride } as unknown as Reflector,
      { sysUserRole: { findMany } } as unknown as PrismaService,
    );
  });

  it('接口未声明权限时直接放行', async () => {
    getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(createContext())).resolves.toBe(true);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('缺少用户身份时返回 403', async () => {
    getAllAndOverride.mockReturnValue(['admin:user:read']);
    await expect(guard.canActivate(createContext())).rejects.toThrow(ForbiddenException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('SUPER_ADMIN 角色直接通过校验', async () => {
    getAllAndOverride.mockReturnValue(['admin:role:read', 'admin:role:delete']);
    findMany.mockResolvedValue([
      {
        role: {
          code: 'SUPER_ADMIN',
          status: true,
          permissions: [],
        },
      },
    ]);
    await expect(guard.canActivate(createContext({ id: 'u1' }))).resolves.toBe(true);
  });

  it('拥有全部所需权限时放行', async () => {
    getAllAndOverride.mockReturnValue(['admin:role:read']);
    findMany.mockResolvedValue([
      {
        role: {
          code: 'AUDITOR',
          status: true,
          permissions: [{ permission: { code: 'admin:role:read' } }],
        },
      },
    ]);
    await expect(guard.canActivate(createContext({ id: 'u2' }))).resolves.toBe(true);
  });

  it('缺少所需权限时返回 403', async () => {
    getAllAndOverride.mockReturnValue(['admin:role:read', 'admin:role:delete']);
    findMany.mockResolvedValue([
      {
        role: {
          code: 'AUDITOR',
          status: true,
          permissions: [{ permission: { code: 'admin:role:read' } }],
        },
      },
    ]);
    await expect(guard.canActivate(createContext({ id: 'u2' }))).rejects.toThrow('无权执行此操作');
  });

  it('停用的角色不再授予权限', async () => {
    getAllAndOverride.mockReturnValue(['admin:role:read']);
    findMany.mockResolvedValue([
      {
        role: {
          code: 'AUDITOR',
          status: false,
          permissions: [{ permission: { code: 'admin:role:read' } }],
        },
      },
    ]);
    await expect(guard.canActivate(createContext({ id: 'u2' }))).rejects.toThrow('无权执行此操作');
  });

  it('停用的 SUPER_ADMIN 角色不再触发超级管理员放行', async () => {
    getAllAndOverride.mockReturnValue(['admin:role:read']);
    findMany.mockResolvedValue([
      {
        role: {
          code: 'SUPER_ADMIN',
          status: false,
          permissions: [],
        },
      },
    ]);
    await expect(guard.canActivate(createContext({ id: 'u3' }))).rejects.toThrow('无权执行此操作');
  });
});
