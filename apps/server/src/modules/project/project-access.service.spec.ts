import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ProjectAccessService, type ProjectAction } from './project-access.service.js';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const TEAM_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

const PERSONAL_PROJECT = {
  id: PROJECT_ID,
  name: 'demo',
  code: 'demo',
  description: null,
  ownerId: USER_ID,
  scopeType: 'PERSONAL',
  teamId: null,
  status: 'ACTIVE',
  currentVersionId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

const TEAM_PROJECT = {
  ...PERSONAL_PROJECT,
  scopeType: 'TEAM',
  teamId: TEAM_ID,
};

describe('ProjectAccessService', () => {
  let prisma: {
    genProject: { findFirst: Mock };
    team: { findFirst: Mock };
    genProjectMember: { findUnique: Mock };
  };
  let service: ProjectAccessService;

  beforeEach(() => {
    prisma = {
      genProject: { findFirst: vi.fn() },
      team: { findFirst: vi.fn() },
      genProjectMember: { findUnique: vi.fn() },
    };
    service = new ProjectAccessService(prisma as unknown as PrismaService);
  });

  it('项目不存在或已软删除时抛出 NotFound', async () => {
    prisma.genProject.findFirst.mockResolvedValue(null);
    await expect(service.assertAccess(PROJECT_ID, USER_ID, 'read')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.genProject.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: PROJECT_ID, deletedAt: null } }),
    );
  });

  it.each<[string, ProjectAction[], ProjectAction[]]>([
    [
      'OWNER',
      ['read', 'update', 'configure', 'generate', 'manage_members', 'delete', 'transfer'],
      [],
    ],
    [
      'MAINTAINER',
      ['read', 'update', 'configure', 'generate', 'manage_members'],
      ['delete', 'transfer'],
    ],
    [
      'DEVELOPER',
      ['read', 'configure', 'generate'],
      ['update', 'manage_members', 'delete', 'transfer'],
    ],
    [
      'VIEWER',
      ['read'],
      ['update', 'configure', 'generate', 'manage_members', 'delete', 'transfer'],
    ],
  ])('角色 %s 的动作权限矩阵正确', async (role, allowed, denied) => {
    prisma.genProject.findFirst.mockResolvedValue(PERSONAL_PROJECT);
    prisma.genProjectMember.findUnique.mockResolvedValue({ role });

    for (const action of allowed) {
      await expect(service.assertAccess(PROJECT_ID, USER_ID, action)).resolves.toMatchObject({
        role,
      });
    }
    for (const action of denied) {
      await expect(service.assertAccess(PROJECT_ID, USER_ID, action)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    }
  });

  it('非项目成员无权访问', async () => {
    prisma.genProject.findFirst.mockResolvedValue(PERSONAL_PROJECT);
    prisma.genProjectMember.findUnique.mockResolvedValue(null);
    await expect(service.assertAccess(PROJECT_ID, USER_ID, 'read')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('团队项目在团队被删除或停用时阻断访问，即使拥有 OWNER 角色', async () => {
    prisma.genProject.findFirst.mockResolvedValue(TEAM_PROJECT);
    prisma.team.findFirst.mockResolvedValue(null);
    prisma.genProjectMember.findUnique.mockResolvedValue({ role: 'OWNER' });

    await expect(service.assertAccess(PROJECT_ID, USER_ID, 'read')).rejects.toThrow(
      '项目所属团队已停用或删除',
    );
    expect(prisma.team.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: TEAM_ID, deletedAt: null, status: 'ACTIVE' },
      }),
    );
  });

  it('个人项目不校验团队状态', async () => {
    prisma.genProject.findFirst.mockResolvedValue(PERSONAL_PROJECT);
    prisma.genProjectMember.findUnique.mockResolvedValue({ role: 'OWNER' });

    const result = await service.assertAccess(PROJECT_ID, USER_ID, 'read');
    expect(result.project).toBe(PERSONAL_PROJECT);
    expect(prisma.team.findFirst).not.toHaveBeenCalled();
  });

  it('团队项目需同时满足团队有效与项目成员授权', async () => {
    prisma.genProject.findFirst.mockResolvedValue(TEAM_PROJECT);
    prisma.team.findFirst.mockResolvedValue({ id: TEAM_ID });
    prisma.genProjectMember.findUnique.mockResolvedValue({ role: 'DEVELOPER' });

    await expect(service.assertAccess(PROJECT_ID, USER_ID, 'configure')).resolves.toMatchObject({
      role: 'DEVELOPER',
    });
    await expect(
      service.assertAccess(PROJECT_ID, USER_ID, 'manage_members'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
