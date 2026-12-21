import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberStatus, Prisma, TeamMemberRole, TeamStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateTeamDto } from './dto/create-team.dto.js';
import type { DeleteTeamDto } from './dto/delete-team.dto.js';
import type { QueryTeamDto } from './dto/query-team.dto.js';
import type { UpdateTeamDto } from './dto/update-team.dto.js';

export const TEAM_ALL_ROLES: TeamMemberRole[] = [
  TeamMemberRole.OWNER,
  TeamMemberRole.ADMIN,
  TeamMemberRole.MEMBER,
  TeamMemberRole.VIEWER,
];

export const TEAM_MANAGER_ROLES: TeamMemberRole[] = [TeamMemberRole.OWNER, TeamMemberRole.ADMIN];

const TEAM_SELECT = {
  id: true,
  name: true,
  code: true,
  description: true,
  avatar: true,
  status: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} as const;

const RUNNING_TASK_STATUSES = ['PENDING', 'QUEUED', 'RUNNING'] as const;

function toSlugBase(name: string): string {
  const base = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base.length >= 2 ? base : 'team';
}

@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getActiveTeam(teamId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: TEAM_SELECT,
    });
    if (!team) throw new NotFoundException('团队不存在');
    if (team.status !== TeamStatus.ACTIVE) {
      throw new ForbiddenException('团队已停用或归档');
    }
    return team;
  }

  async getMembership(teamId: string, userId: string) {
    return this.prisma.teamMember.findUnique({
      where: {
        teamId_userId: { teamId, userId },
      },
    });
  }

  /**
   * 校验当前用户是团队有效成员且具备指定团队角色，返回其成员记录。
   * 所有团队相关业务都必须先通过该方法校验，不能仅依赖前端隐藏入口。
   */
  async assertTeamRole(teamId: string, userId: string, allowedRoles: TeamMemberRole[]) {
    await this.getActiveTeam(teamId);
    const membership = await this.getMembership(teamId, userId);
    if (!membership || membership.status !== MemberStatus.ACTIVE) {
      throw new ForbiddenException('无权访问该团队');
    }
    if (!allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('当前团队角色无权执行此操作');
    }
    return membership;
  }

  private async resolveUniqueCode(name: string, requested?: string): Promise<string> {
    if (requested) {
      const existing = await this.prisma.team.findUnique({
        where: { code: requested },
        select: { id: true },
      });
      if (existing) throw new ConflictException('团队标识已存在');
      return requested;
    }

    const base = toSlugBase(name);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${randomBytes(3).toString('hex')}`;
      const existing = await this.prisma.team.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException('团队标识生成失败，请手动指定团队标识');
  }

  async createTeam(userId: string, dto: CreateTeamDto, actor: ActorContext) {
    const name = dto.name.trim();
    const code = await this.resolveUniqueCode(name, dto.slug);

    const team = await this.prisma.$transaction(async (tx) => {
      const created = await tx.team.create({
        data: {
          name,
          code,
          description: dto.description?.trim() || null,
          ownerId: userId,
          status: TeamStatus.ACTIVE,
        },
        select: TEAM_SELECT,
      });

      await tx.teamMember.create({
        data: {
          teamId: created.id,
          userId,
          role: TeamMemberRole.OWNER,
          status: MemberStatus.ACTIVE,
          joinedAt: new Date(),
        },
      });

      return created;
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:create',
      resourceType: 'team',
      resourceId: team.id,
      meta: actor.meta,
      detail: { name: team.name, code: team.code },
    });

    return { ...team, slug: team.code, myRole: TeamMemberRole.OWNER };
  }

  async listMyTeams(userId: string, query: QueryTeamDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const keyword = query.keyword?.trim();

    const teamWhere: Prisma.TeamWhereInput = {
      deletedAt: null,
      status: TeamStatus.ACTIVE,
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword, mode: 'insensitive' } },
              { code: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const where: Prisma.TeamMemberWhereInput = {
      userId,
      status: MemberStatus.ACTIVE,
      team: teamWhere,
    };

    const [memberships, total] = await Promise.all([
      this.prisma.teamMember.findMany({
        where,
        select: {
          role: true,
          team: { select: TEAM_SELECT },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.teamMember.count({ where }),
    ]);

    return {
      list: memberships
        .filter((item) => item.team)
        .map((item) => ({
          ...item.team,
          slug: item.team.code,
          myRole: item.role,
        })),
      total,
      page,
      pageSize,
    };
  }

  async getTeam(teamId: string, userId: string) {
    const membership = await this.assertTeamRole(teamId, userId, TEAM_ALL_ROLES);
    const team = await this.getActiveTeam(teamId);
    const memberCount = await this.prisma.teamMember.count({
      where: { teamId, status: MemberStatus.ACTIVE },
    });
    return { ...team, slug: team.code, myRole: membership.role, memberCount };
  }

  async updateTeam(teamId: string, userId: string, dto: UpdateTeamDto, actor: ActorContext) {
    await this.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);
    const team = await this.getActiveTeam(teamId);

    const data: Prisma.TeamUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = dto.description.trim() || null;

    if (Object.keys(data).length === 0) {
      return { ...team, slug: team.code };
    }

    const updated = await this.prisma.team.update({
      where: { id: teamId },
      data,
      select: TEAM_SELECT,
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:update',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: {
        before: { name: team.name, description: team.description },
        after: { name: updated.name, description: updated.description },
      },
    });

    return { ...updated, slug: updated.code };
  }

  async deleteTeam(teamId: string, userId: string, dto: DeleteTeamDto, actor: ActorContext) {
    const team = await this.getActiveTeam(teamId);
    const membership = await this.getMembership(teamId, userId);
    if (
      !membership ||
      membership.status !== MemberStatus.ACTIVE ||
      membership.role !== TeamMemberRole.OWNER
    ) {
      throw new ForbiddenException('只有团队所有者可以删除团队');
    }

    if (dto.confirmCode.trim().toLowerCase() !== team.code.toLowerCase()) {
      throw new BadRequestException('请输入正确的团队标识以确认删除');
    }

    const projects = await this.prisma.genProject.findMany({
      where: { teamId, deletedAt: null },
      select: { id: true },
    });
    if (projects.length > 0) {
      const runningTasks = await this.prisma.genTask.count({
        where: {
          projectId: { in: projects.map((item) => item.id) },
          status: { in: [...RUNNING_TASK_STATUSES] },
        },
      });
      if (runningTasks > 0) {
        throw new BadRequestException('团队存在进行中的生成任务，暂时无法删除');
      }
    }

    // 软删除：保留项目、版本与生成产物的可追溯关系
    await this.prisma.team.update({
      where: { id: teamId },
      data: { deletedAt: new Date(), status: TeamStatus.ARCHIVED },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:delete',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: { name: team.name, code: team.code },
    });

    return { success: true };
  }
}
