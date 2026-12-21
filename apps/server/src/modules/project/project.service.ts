import { BadRequestException, Injectable } from '@nestjs/common';
import {
  Prisma,
  ProjectMemberRole,
  ProjectScopeType as PrismaProjectScopeType,
  ProjectStatus,
  TeamMemberRole,
  TeamStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { TeamService } from '../team/team.service.js';
import type { CreateProjectDto } from './dto/create-project.dto.js';
import { ProjectScopeType } from './dto/create-project.dto.js';
import type { QueryProjectDto } from './dto/query-project.dto.js';
import type { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectAccessService } from './project-access.service.js';

const RUNNING_TASK_STATUSES = ['PENDING', 'QUEUED', 'RUNNING'] as const;

function toProjectCodeBase(name: string): string {
  const base = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base.length >= 2 ? base : 'project';
}

@Injectable()
export class ProjectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly teamService: TeamService,
    private readonly projectAccess: ProjectAccessService,
  ) {}

  private async resolveUniqueCode(userId: string, name: string): Promise<string> {
    const base = toProjectCodeBase(name);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${randomBytes(3).toString('hex')}`;
      const existing = await this.prisma.genProject.findUnique({
        where: { ownerId_code: { ownerId: userId, code: candidate } },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    throw new BadRequestException('项目编码生成失败，请修改项目名称后重试');
  }

  async createProject(userId: string, dto: CreateProjectDto, actor: ActorContext) {
    if (dto.scopeType === ProjectScopeType.PERSONAL && dto.teamId) {
      throw new BadRequestException('个人项目不能关联团队');
    }
    if (dto.scopeType === ProjectScopeType.TEAM && !dto.teamId) {
      throw new BadRequestException('团队项目必须指定团队');
    }

    if (dto.scopeType === ProjectScopeType.TEAM && dto.teamId) {
      await this.teamService.assertTeamRole(dto.teamId, userId, [
        TeamMemberRole.OWNER,
        TeamMemberRole.ADMIN,
        TeamMemberRole.MEMBER,
      ]);
    }

    const name = dto.name.trim();
    const code = await this.resolveUniqueCode(userId, name);
    const teamId = dto.scopeType === ProjectScopeType.TEAM ? (dto.teamId ?? null) : null;

    const project = await this.prisma.$transaction(async (tx) => {
      const created = await tx.genProject.create({
        data: {
          name,
          code,
          description: dto.description?.trim() || null,
          scopeType: dto.scopeType as PrismaProjectScopeType,
          ownerId: userId,
          teamId,
          status: ProjectStatus.ACTIVE,
        },
      });

      await tx.genProjectMember.create({
        data: {
          projectId: created.id,
          userId,
          role: ProjectMemberRole.OWNER,
        },
      });

      await tx.genProjectConfig.create({
        data: {
          projectId: created.id,
          configVersion: 1,
          frontendConfig: {},
          backendConfig: {},
          databaseConfig: {},
          buildConfig: {},
          extraConfig: {},
          createdBy: userId,
        },
      });

      return created;
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:create',
      resourceType: 'project',
      resourceId: project.id,
      meta: actor.meta,
      detail: { name: project.name, code: project.code, scopeType: project.scopeType, teamId },
    });

    const team = teamId
      ? await this.prisma.team.findUnique({
          where: { id: teamId },
          select: { id: true, name: true, code: true },
        })
      : null;

    return {
      ...project,
      team,
      myRole: ProjectMemberRole.OWNER,
    };
  }

  async listMyProjects(userId: string, query: QueryProjectDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const keyword = query.keyword?.trim();

    const and: Prisma.GenProjectWhereInput[] = [
      {
        OR: [
          { scopeType: PrismaProjectScopeType.PERSONAL },
          {
            scopeType: PrismaProjectScopeType.TEAM,
            team: { deletedAt: null, status: TeamStatus.ACTIVE },
          },
        ],
      },
    ];
    if (query.scopeType) {
      and.push({ scopeType: query.scopeType as PrismaProjectScopeType });
    }
    if (keyword) {
      and.push({
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { code: { contains: keyword, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.GenProjectWhereInput = {
      deletedAt: null,
      members: { some: { userId } },
      AND: and,
    };

    const [rows, total] = await Promise.all([
      this.prisma.genProject.findMany({
        where,
        include: {
          members: { where: { userId }, select: { role: true } },
          team: { select: { id: true, name: true, code: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.genProject.count({ where }),
    ]);

    return {
      list: rows.map(({ members, ...project }) => ({
        ...project,
        myRole: members[0]?.role ?? null,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getProject(projectId: string, userId: string) {
    const { project, role } = await this.projectAccess.assertAccess(projectId, userId, 'read');

    const team =
      project.scopeType === PrismaProjectScopeType.TEAM && project.teamId
        ? await this.prisma.team.findUnique({
            where: { id: project.teamId },
            select: { id: true, name: true, code: true },
          })
        : null;
    const memberCount = await this.prisma.genProjectMember.count({ where: { projectId } });

    return { ...project, team, myRole: role, memberCount };
  }

  async updateProject(
    projectId: string,
    userId: string,
    dto: UpdateProjectDto,
    actor: ActorContext,
  ) {
    const { project, role } = await this.projectAccess.assertAccess(projectId, userId, 'update');

    const data: Prisma.GenProjectUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = dto.description.trim() || null;

    if (Object.keys(data).length === 0) {
      return { ...project, myRole: role };
    }

    const updated = await this.prisma.genProject.update({
      where: { id: projectId },
      data,
      select: {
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
      },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:update',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: {
        before: { name: project.name, description: project.description },
        after: { name: updated.name, description: updated.description },
      },
    });

    return { ...updated, myRole: role };
  }

  async deleteProject(projectId: string, userId: string, actor: ActorContext) {
    const { project } = await this.projectAccess.assertAccess(projectId, userId, 'delete');

    const runningTasks = await this.prisma.genTask.count({
      where: { projectId, status: { in: [...RUNNING_TASK_STATUSES] } },
    });
    if (runningTasks > 0) {
      throw new BadRequestException('项目存在进行中的生成任务，暂时无法删除');
    }

    await this.prisma.genProject.update({
      where: { id: projectId },
      data: { deletedAt: new Date(), status: ProjectStatus.DELETED },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:delete',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: { name: project.name, code: project.code },
    });

    return { success: true };
  }
}
