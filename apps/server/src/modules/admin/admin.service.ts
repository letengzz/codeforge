import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PermissionType, UserStatus } from '@prisma/client';
import { SUPER_ADMIN_ROLE_CODE } from '../../common/constants/permission-codes.js';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { collectGrantedPermissions, hasSuperAdminRole } from '../../common/utils/rbac.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { UpdateUserRolesDto } from './dto/update-user-roles.dto.js';

interface PermissionView {
  code: string;
  name: string;
  type: PermissionType;
  path: string | null;
  sort: number;
}

const ASSIGNMENT_SELECT = {
  role: {
    select: {
      code: true,
      status: true,
      permissions: {
        select: {
          permission: {
            select: {
              code: true,
              name: true,
              type: true,
              path: true,
              sort: true,
            },
          },
        },
      },
    },
  },
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getMyPermissions(userId: string) {
    const assignments = await this.prisma.sysUserRole.findMany({
      where: { userId },
      select: ASSIGNMENT_SELECT,
    });

    let permissions: PermissionView[];
    if (hasSuperAdminRole(assignments)) {
      permissions = await this.prisma.sysPermission.findMany({
        orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
        select: {
          code: true,
          name: true,
          type: true,
          path: true,
          sort: true,
        },
      });
    } else {
      const permissionMap = new Map<string, PermissionView>();
      for (const item of assignments) {
        if (!item.role.status) continue;
        for (const rp of item.role.permissions) {
          permissionMap.set(rp.permission.code, rp.permission);
        }
      }
      permissions = [...permissionMap.values()].sort((a, b) => a.sort - b.sort);
    }

    return {
      permissions: permissions.map((item) => item.code),
      menus: permissions
        .filter((item) => item.type === PermissionType.MENU && item.path)
        .map((item) => ({
          name: item.name,
          path: item.path as string,
          permission: item.code,
        })),
    };
  }

  async updateUserRoles(targetUserId: string, dto: UpdateUserRolesDto, actor: ActorContext) {
    const targetUser = await this.prisma.sysUser.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, username: true },
    });
    if (!targetUser) throw new NotFoundException('用户不存在');

    const roleIds = [...new Set(dto.roleIds)];
    const roles = roleIds.length
      ? await this.prisma.sysRole.findMany({
          where: { id: { in: roleIds } },
          select: {
            id: true,
            code: true,
            name: true,
            permissions: {
              select: { permission: { select: { code: true } } },
            },
          },
        })
      : [];
    if (roles.length !== roleIds.length) {
      throw new BadRequestException('包含不存在的角色');
    }

    const operatorAssignments = await this.prisma.sysUserRole.findMany({
      where: { userId: actor.actorId },
      select: ASSIGNMENT_SELECT,
    });
    const operatorIsSuper = hasSuperAdminRole(operatorAssignments);

    if (!operatorIsSuper) {
      if (actor.actorId === targetUserId) {
        throw new ForbiddenException('不能修改自己的角色');
      }
      if (roles.some((role) => role.code === SUPER_ADMIN_ROLE_CODE)) {
        throw new ForbiddenException('只有超级管理员可以授予超级管理员角色');
      }
      const granted = collectGrantedPermissions(operatorAssignments);
      const requestedCodes = roles.flatMap((role) =>
        role.permissions.map((rp) => rp.permission.code),
      );
      if (requestedCodes.some((code) => !granted.has(code))) {
        throw new ForbiddenException('不能授予超出自身权限范围的权限');
      }
    }

    const currentRoles = await this.prisma.sysUserRole.findMany({
      where: { userId: targetUserId },
      select: { roleId: true, role: { select: { code: true } } },
    });
    const wasSuperAdmin = currentRoles.some((item) => item.role.code === SUPER_ADMIN_ROLE_CODE);
    const willBeSuperAdmin = roles.some((role) => role.code === SUPER_ADMIN_ROLE_CODE);

    if (wasSuperAdmin && !willBeSuperAdmin) {
      const superAdminRole = await this.prisma.sysRole.findUnique({
        where: { code: SUPER_ADMIN_ROLE_CODE },
        select: { id: true },
      });
      if (superAdminRole) {
        const holders = await this.prisma.sysUserRole.findMany({
          where: { roleId: superAdminRole.id },
          select: {
            userId: true,
            user: { select: { status: true, deletedAt: true } },
          },
        });
        const remaining = holders.filter(
          (item) =>
            item.userId !== targetUserId &&
            item.user.status === UserStatus.ACTIVE &&
            item.user.deletedAt === null,
        );
        if (remaining.length === 0) {
          throw new BadRequestException('不能移除最后一个超级管理员');
        }
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.sysUserRole.deleteMany({ where: { userId: targetUserId } });
      if (roleIds.length > 0) {
        await tx.sysUserRole.createMany({
          data: roleIds.map((roleId) => ({ userId: targetUserId, roleId })),
        });
      }
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'user:assign-roles',
      resourceType: 'user',
      resourceId: targetUserId,
      meta: actor.meta,
      detail: {
        username: targetUser.username,
        beforeRoleIds: currentRoles.map((item) => item.roleId),
        afterRoleIds: roleIds,
        afterRoleCodes: roles.map((role) => role.code),
      },
    });

    return {
      userId: targetUserId,
      roles: roles.map((role) => ({
        id: role.id,
        code: role.code,
        name: role.name,
      })),
    };
  }
}
