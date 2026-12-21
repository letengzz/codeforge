import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProjectMemberRole, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AddProjectMemberDto } from './dto/add-project-member.dto.js';
import type { TransferProjectOwnershipDto } from './dto/transfer-project-ownership.dto.js';
import type { UpdateProjectMemberDto } from './dto/update-project-member.dto.js';
import { ProjectAccessService } from './project-access.service.js';

const MEMBER_USER_SELECT = {
  id: true,
  username: true,
  nickname: true,
  email: true,
  avatar: true,
} as const;

@Injectable()
export class ProjectMemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly projectAccess: ProjectAccessService,
  ) {}

  async listMembers(projectId: string, userId: string) {
    await this.projectAccess.assertAccess(projectId, userId, 'read');

    const members = await this.prisma.genProjectMember.findMany({
      where: { projectId },
      select: {
        id: true,
        userId: true,
        role: true,
        createdAt: true,
        user: { select: MEMBER_USER_SELECT },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((member) => ({
      id: member.id,
      userId: member.userId,
      role: member.role,
      createdAt: member.createdAt,
      user: member.user,
    }));
  }

  async addMember(
    projectId: string,
    userId: string,
    dto: AddProjectMemberDto,
    actor: ActorContext,
  ) {
    await this.projectAccess.assertAccess(projectId, userId, 'manage_members');

    const email = dto.email.trim().toLowerCase();
    const target = await this.prisma.sysUser.findFirst({
      where: { email, deletedAt: null, status: UserStatus.ACTIVE },
      select: { id: true, username: true, email: true, nickname: true },
    });
    if (!target) throw new NotFoundException('用户不存在或未激活');

    if (target.id === userId) {
      throw new BadRequestException('不能添加自己为项目成员');
    }

    const existing = await this.prisma.genProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId: target.id } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('该用户已是项目成员');

    const member = await this.prisma.genProjectMember.create({
      data: {
        projectId,
        userId: target.id,
        role: dto.role as ProjectMemberRole,
      },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:member-add',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: { memberUserId: target.id, email, role: dto.role },
    });

    return { ...member, user: target };
  }

  async updateMemberRole(
    projectId: string,
    userId: string,
    targetUserId: string,
    dto: UpdateProjectMemberDto,
    actor: ActorContext,
  ) {
    const { role: operatorRole } = await this.projectAccess.assertAccess(
      projectId,
      userId,
      'manage_members',
    );
    const target = await this.prisma.genProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
    if (!target) throw new NotFoundException('项目成员不存在');

    if (target.userId === userId) {
      throw new BadRequestException('不能修改自己的项目角色');
    }
    if (target.role === ProjectMemberRole.OWNER) {
      if (operatorRole !== ProjectMemberRole.OWNER) {
        throw new ForbiddenException('管理员不能修改项目所有者的角色');
      }
      throw new BadRequestException('不能直接降级项目所有者，请使用所有权转移');
    }
    if (target.role === dto.role) {
      return target;
    }

    const updated = await this.prisma.genProjectMember.update({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      data: { role: dto.role as ProjectMemberRole },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:member-role-update',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: {
        memberUserId: targetUserId,
        before: target.role,
        after: dto.role,
      },
    });

    return updated;
  }

  async removeMember(projectId: string, userId: string, targetUserId: string, actor: ActorContext) {
    const { role: operatorRole } = await this.projectAccess.assertAccess(
      projectId,
      userId,
      'manage_members',
    );
    const target = await this.prisma.genProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
    if (!target) throw new NotFoundException('项目成员不存在');

    if (target.userId === userId) {
      throw new BadRequestException('不能移除自己');
    }
    if (target.role === ProjectMemberRole.OWNER) {
      if (operatorRole !== ProjectMemberRole.OWNER) {
        throw new ForbiddenException('管理员不能移除项目所有者');
      }
      throw new BadRequestException('不能移除项目所有者，请先转移所有权');
    }

    await this.prisma.genProjectMember.delete({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:member-remove',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: { memberUserId: targetUserId, role: target.role },
    });

    return { success: true };
  }

  async transferOwnership(
    projectId: string,
    userId: string,
    dto: TransferProjectOwnershipDto,
    actor: ActorContext,
  ) {
    await this.projectAccess.assertAccess(projectId, userId, 'transfer');

    if (dto.userId === userId) {
      throw new BadRequestException('不能将所有权转移给自己');
    }

    const target = await this.prisma.genProjectMember.findUnique({
      where: { projectId_userId: { projectId, userId: dto.userId } },
    });
    if (!target) {
      throw new BadRequestException('目标用户不是项目成员');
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
    await this.prisma.$transaction(async (tx) => {
      await tx.genProject.update({
        where: { id: projectId },
        data: { ownerId: dto.userId },
      });
      await tx.genProjectMember.update({
        where: { projectId_userId: { projectId, userId: dto.userId } },
        data: { role: ProjectMemberRole.OWNER },
      });
      await tx.genProjectMember.update({
        where: { projectId_userId: { projectId, userId } },
        data: { role: ProjectMemberRole.MAINTAINER },
      });
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'project:transfer-ownership',
      resourceType: 'project',
      resourceId: projectId,
      meta: actor.meta,
      detail: {
        fromUserId: userId,
        toUserId: dto.userId,
        toPreviousRole: previousOwnerRole,
      },
    });

    return {
      projectId,
      ownerId: dto.userId,
      previousOwnerRole: ProjectMemberRole.MAINTAINER,
    };
  }
}
