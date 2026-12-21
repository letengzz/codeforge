import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectMemberRole, ProjectScopeType, TeamStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

export type ProjectAction =
  'read' | 'update' | 'configure' | 'generate' | 'manage_members' | 'delete' | 'transfer';

export const PROJECT_ROLE_ACTIONS: Record<ProjectMemberRole, ProjectAction[]> = {
  OWNER: ['read', 'update', 'configure', 'generate', 'manage_members', 'delete', 'transfer'],
  MAINTAINER: ['read', 'update', 'configure', 'generate', 'manage_members'],
  DEVELOPER: ['read', 'configure', 'generate'],
  VIEWER: ['read'],
};

const ACCESS_PROJECT_SELECT = {
  id: true,
  name: true,
  code: true,
  description: true,
  ownerId: true,
  scopeType: true,
  teamId: true,
  status: true,
  currentVersionId: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} as const;

/**
 * 项目级访问控制：统一封装“项目存在且未删除 + 团队项目所属团队有效 + 项目成员角色具备动作权限”。
 * 后续配置、插件、模板、任务等模块必须复用本服务，不要各自复制权限判断。
 */
@Injectable()
export class ProjectAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAccess(projectId: string, userId: string, action: ProjectAction) {
    const project = await this.prisma.genProject.findFirst({
      where: { id: projectId, deletedAt: null },
      select: ACCESS_PROJECT_SELECT,
    });
    if (!project) throw new NotFoundException('项目不存在');

    if (project.scopeType === ProjectScopeType.TEAM) {
      if (!project.teamId) throw new ForbiddenException('项目归属异常，无法访问');
      const team = await this.prisma.team.findFirst({
        where: {
          id: project.teamId,
          deletedAt: null,
          status: TeamStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (!team) throw new ForbiddenException('项目所属团队已停用或删除');
    }

    const membership = await this.prisma.genProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    const role = membership?.role;
    if (!role || !PROJECT_ROLE_ACTIONS[role]?.includes(action)) {
      throw new ForbiddenException('无权访问或操作该项目');
    }

    return { project, role };
  }
}
