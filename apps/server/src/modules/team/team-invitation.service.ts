import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvitationStatus, MemberStatus, TeamMemberRole, UserStatus } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { InviteMemberDto } from './dto/invite-member.dto.js';
import { TEAM_MANAGER_ROLES, TeamService } from './team.service.js';

const INVITATION_TTL_DAYS = 7;
const INVITATION_SELECT = {
  id: true,
  teamId: true,
  inviterId: true,
  inviteeEmail: true,
  role: true,
  status: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
} as const;

@Injectable()
export class TeamInvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly teamService: TeamService,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async resolvePendingInvitation(token: string) {
    const invitation = await this.prisma.teamInvitation.findUnique({
      where: { inviteCodeHash: this.hashToken(token) },
    });
    if (!invitation) throw new NotFoundException('邀请不存在或已失效');
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('邀请已失效或已被处理');
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      await this.prisma.teamInvitation.updateMany({
        where: { id: invitation.id, status: InvitationStatus.PENDING },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('邀请已过期');
    }
    return invitation;
  }

  private async assertInvitee(invitation: { inviteeEmail: string }, userId: string) {
    const user = await this.prisma.sysUser.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, status: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('当前账号不可用');
    }
    if (user.email.trim().toLowerCase() !== invitation.inviteeEmail.trim().toLowerCase()) {
      throw new ForbiddenException('该邀请不属于当前账号');
    }
    return user;
  }

  async createInvitation(
    teamId: string,
    userId: string,
    dto: InviteMemberDto,
    actor: ActorContext,
  ) {
    await this.teamService.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);
    const email = dto.email.trim().toLowerCase();
    const role = (dto.role as TeamMemberRole | undefined) ?? TeamMemberRole.MEMBER;

    const invitee = await this.prisma.sysUser.findFirst({
      where: { email, deletedAt: null },
      select: { id: true },
    });
    if (invitee) {
      const existingMember = await this.prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: invitee.id } },
        select: { id: true },
      });
      if (existingMember) throw new ConflictException('该邮箱用户已是团队成员');
    }

    const now = new Date();
    await this.prisma.teamInvitation.updateMany({
      where: {
        teamId,
        inviteeEmail: email,
        status: InvitationStatus.PENDING,
        expiresAt: { lt: now },
      },
      data: { status: InvitationStatus.EXPIRED },
    });

    const pending = await this.prisma.teamInvitation.findFirst({
      where: { teamId, inviteeEmail: email, status: InvitationStatus.PENDING },
      select: { id: true, expiresAt: true },
    });
    if (pending && pending.expiresAt.getTime() > now.getTime()) {
      throw new ConflictException('该邮箱已有待处理的邀请');
    }
    if (pending) {
      await this.prisma.teamInvitation.updateMany({
        where: { id: pending.id, status: InvitationStatus.PENDING },
        data: { status: InvitationStatus.EXPIRED },
      });
    }

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.teamInvitation.create({
      data: {
        teamId,
        inviterId: userId,
        inviteeEmail: email,
        inviteCodeHash: this.hashToken(token),
        role,
        status: InvitationStatus.PENDING,
        expiresAt,
      },
      select: INVITATION_SELECT,
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:invite',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: { invitationId: invitation.id, email, role },
    });

    // 原始 Token 只在创建时返回一次，数据库仅保存哈希，也不写入审计日志
    return { ...invitation, token };
  }

  async listInvitations(teamId: string, userId: string) {
    await this.teamService.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);

    const invitations = await this.prisma.teamInvitation.findMany({
      where: { teamId },
      select: INVITATION_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    const now = Date.now();
    return invitations.map((invitation) => ({
      ...invitation,
      expired:
        invitation.status === InvitationStatus.PENDING && invitation.expiresAt.getTime() <= now,
    }));
  }

  async revokeInvitation(
    teamId: string,
    userId: string,
    invitationId: string,
    actor: ActorContext,
  ) {
    await this.teamService.assertTeamRole(teamId, userId, TEAM_MANAGER_ROLES);
    const invitation = await this.prisma.teamInvitation.findUnique({
      where: { id: invitationId },
      select: { id: true, teamId: true, status: true, inviteeEmail: true },
    });
    if (!invitation || invitation.teamId !== teamId) {
      throw new NotFoundException('邀请不存在');
    }
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('仅待处理的邀请可以撤销');
    }

    const result = await this.prisma.teamInvitation.updateMany({
      where: { id: invitationId, status: InvitationStatus.PENDING },
      data: { status: InvitationStatus.REVOKED },
    });
    if (result.count !== 1) {
      throw new BadRequestException('邀请已失效或已被处理');
    }

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:invite-revoke',
      resourceType: 'team',
      resourceId: teamId,
      meta: actor.meta,
      detail: { invitationId, email: invitation.inviteeEmail },
    });

    return { success: true };
  }

  async acceptInvitation(token: string, userId: string, actor: ActorContext) {
    const invitation = await this.resolvePendingInvitation(token);
    await this.assertInvitee(invitation, userId);
    const team = await this.teamService.getActiveTeam(invitation.teamId);

    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.teamInvitation.updateMany({
        where: { id: invitation.id, status: InvitationStatus.PENDING },
        data: { status: InvitationStatus.ACCEPTED, acceptedAt: now },
      });
      if (updated.count !== 1) {
        throw new BadRequestException('邀请已失效或已被处理');
      }

      const existing = await tx.teamMember.findUnique({
        where: { teamId_userId: { teamId: invitation.teamId, userId } },
      });
      if (existing) {
        if (existing.status === MemberStatus.ACTIVE) {
          return { alreadyMember: true, role: existing.role };
        }
        await tx.teamMember.update({
          where: { teamId_userId: { teamId: invitation.teamId, userId } },
          data: { role: invitation.role, status: MemberStatus.ACTIVE, joinedAt: now },
        });
        return { alreadyMember: false, role: invitation.role };
      }

      await tx.teamMember.create({
        data: {
          teamId: invitation.teamId,
          userId,
          role: invitation.role,
          status: MemberStatus.ACTIVE,
          joinedAt: now,
        },
      });
      return { alreadyMember: false, role: invitation.role };
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:invite-accept',
      resourceType: 'team',
      resourceId: invitation.teamId,
      meta: actor.meta,
      detail: {
        invitationId: invitation.id,
        role: outcome.role,
        alreadyMember: outcome.alreadyMember,
      },
    });

    return {
      teamId: invitation.teamId,
      teamName: team.name,
      role: outcome.role,
      alreadyMember: outcome.alreadyMember,
    };
  }

  async declineInvitation(token: string, userId: string, actor: ActorContext) {
    const invitation = await this.resolvePendingInvitation(token);
    await this.assertInvitee(invitation, userId);

    const result = await this.prisma.teamInvitation.updateMany({
      where: { id: invitation.id, status: InvitationStatus.PENDING },
      data: { status: InvitationStatus.DECLINED },
    });
    if (result.count !== 1) {
      throw new BadRequestException('邀请已失效或已被处理');
    }

    await this.audit.record({
      actorId: actor.actorId,
      action: 'team:invite-decline',
      resourceType: 'team',
      resourceId: invitation.teamId,
      meta: actor.meta,
      detail: { invitationId: invitation.id },
    });

    return { success: true };
  }
}
