import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberStatus, TeamMemberRole } from '@prisma/client';
import * as argon2 from 'argon2';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { TransferTeamOwnershipDto } from './dto/transfer-team-ownership.dto.js';
import type { UpdateMemberRoleDto } from './dto/update-member-role.dto.js';
import { TEAM_ALL_ROLES, TEAM_MANAGER_ROLES, TeamService } from './team.service.js';

const MEMBER_USER_SELECT = {
  id: true,
  username: true,
  nickname: true,
  email: true,
  avatar: true,
} as const;

@Injectable()
export class TeamMemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly teamService: TeamService,
  ) {}

  async listMembers(teamId: string, userId: string) {
    await this.teamService.assertTeamRole(teamId, userId, TEAM_ALL_ROLES);

    const members = await this.prisma.teamMember.findMany({
      where: { teamId, status: MemberStatus.ACTIVE },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        joinedAt: true,
        createdAt: true,
        user: { select: MEMBER_USER_SELECT },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((member) => ({
      id: member.id,
      userId: member.userId,
      role: member.role,
      status: member.status,
      joinedAt: member.joinedAt,
      createdAt: member.createdAt,
      user: member.user,
    }));
  }

  async updateMemberRole(
    teamId: string,
    userId: string,
    targetUserId: string,
    dto: UpdateMemberRoleDto,
    actor: ActorContext,
  ) {
    const operator = await this.teamService.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);
    const target = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: targetUserId } },
    });
    if (!target) throw new NotFoundException('团队成员不存在');

    if (target.role === TeamMemberRole.OWNER) {
      if (operator.role !== TeamMemberRole.OWNER) {
        throw new ForbiddenException('管理员不能修改团队所有者的角色');
      }
      throw new BadRequestException('不能直接降级团队所有者，请使用所有权转移');
    }

    if (target.userId === userId) {
      throw new BadRequestException('不能修改自己的团队角色');
    }

    if (target.role === dto.role) {
      return target;
    }

    const updated = await this.prisma.teamMember.update({
      where: { teamId_userId: { teamId, userId: targetUserId } },
      data: { role: dto.role as TeamMemberRole },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:member-role-update',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: {
        memberUserId: targetUserId,
        before: target.role,
        after: dto.role,
      },
    });

    return updated;
  }

  async removeMember(teamId: string, userId: string, targetUserId: string, actor: ActorContext) {
    const operator = await this.teamService.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);
    const target = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: targetUserId } },
    });
    if (!target) throw new NotFoundException('团队成员不存在');

    if (target.userId === userId) {
      throw new BadRequestException('不能移除自己');
    }
    if (target.role === TeamMemberRole.OWNER) {
      if (operator.role !== TeamMemberRole.OWNER) {
        throw new ForbiddenException('管理员不能移除团队所有者');
      }
      throw new BadRequestException('不能移除团队所有者，请先转移所有权');
    }
    if (operator.role === TeamMemberRole.ADMIN && target.role === TeamMemberRole.ADMIN) {
      throw new ForbiddenException('管理员不能移除其他管理员');
    }

    await this.prisma.teamMember.delete({
      where: { teamId_userId: { teamId, userId: targetUserId } },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:member-remove',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: { memberUserId: targetUserId, role: target.role },
    });

    return { success: true };
  }

  async transferOwnership(
    teamId: string,
    userId: string,
    dto: TransferTeamOwnershipDto,
    actor: ActorContext,
  ) {
    await this.teamService.assertTeamRole(teamId, userId, [TeamMemberRole.OWNER]);
    const team = await this.teamService.getActiveTeam(teamId);

    if (dto.userId === userId) {
      throw new BadRequestException('不能将所有权转移给自己');
    }

    const target = await this.prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: dto.userId } },
    });
    if (!target || target.status !== MemberStatus.ACTIVE) {
      throw new BadRequestException('目标用户不是有效的团队成员');
    }

    const operator = await this.prisma.sysUser.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!operator) throw new NotFoundException('当前用户不存在');
    const passwordValid = await argon2
      .verify(operator.passwordHash, dto.password)
      .catch(() => false);
    if (!passwordValid) {
      throw new ForbiddenException('密码校验失败，无法转移所有权');
    }

    const previousOwnerRole = target.role;
    const updated = await this.prisma.$transaction(async (tx) => {
      const nextTeam = await tx.team.update({
        where: { id: teamId },
        data: { ownerId: dto.userId },
      });
      await tx.teamMember.update({
        where: { teamId_userId: { teamId, userId: dto.userId } },
        data: { role: TeamMemberRole.OWNER },
      });
      await tx.teamMember.update({
        where: { teamId_userId: { teamId, userId } },
        data: { role: TeamMemberRole.ADMIN },
      });
      return nextTeam;
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:transfer-ownership',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: {
        fromUserId: userId,
        toUserId: dto.userId,
        toPreviousRole: previousOwnerRole,
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      code: updated.code,
      slug: updated.code,
      ownerId: updated.ownerId,
      status: updated.status,
      previousOwnerRole: TeamMemberRole.ADMIN,
      teamName: team.name,
    };
  }
}
