import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SUPER_ADMIN_ROLE_CODE } from '../../common/constants/permission-codes.js';
import type { ActorContext } from '../../common/types/authenticated-user.js';
import { collectGrantedPermissions, hasSuperAdminRole } from '../../common/utils/rbac.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { CreateRoleDto } from './dto/create-role.dto.js';
import type { QueryRoleDto } from './dto/query-role.dto.js';
import type { UpdateRoleDto } from './dto/update-role.dto.js';
import type { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto.js';

const ROLE_BASIC_SELECT = {
  id: true,
  name: true,
  code: true,
  description: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class RoleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: QueryRoleDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const keyword = query.keyword?.trim();
    const where: Prisma.SysRoleWhereInput = keyword
      ? {
          OR: [
            { name: { contains: keyword, mode: 'insensitive' } },
            { code: { contains: keyword, mode: 'insensitive' } },
          ],
        }
      : {};

    const [roles, total] = await Promise.all([
      this.prisma.sysRole.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          ...ROLE_BASIC_SELECT,
          _count: { select: { users: true, permissions: true } },
        },
      }),
      this.prisma.sysRole.count({ where }),
    ]);

    return {
      list: roles.map((role) => ({
        ...role,
        isSystem: role.code === SUPER_ADMIN_ROLE_CODE,
        userCount: role._count.users,
        permissionCount: role._count.permissions,
      })),
      total,
      page,
      pageSize,
    };
  }

  async get(id: string) {
    const role = await this.prisma.sysRole.findUnique({
      where: { id },
      select: {
        ...ROLE_BASIC_SELECT,
        permissions: {
          select: {
            permission: {
              select: {
                id: true,
                name: true,
                code: true,
                type: true,
                path: true,
                method: true,
                sort: true,
              },
            },
          },
        },
        _count: { select: { users: true } },
      },
    });
    if (!role) throw new NotFoundException('角色不存在');

    const permissions = role.permissions
      .map((item) => item.permission)
      .sort((a, b) => a.sort - b.sort);

    return {
      id: role.id,
      name: role.name,
      code: role.code,
      description: role.description,
      status: role.status,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      isSystem: role.code === SUPER_ADMIN_ROLE_CODE,
      userCount: role._count.users,
      permissions,
    };
  }

  async create(dto: CreateRoleDto, actor: ActorContext) {
    const code = dto.code.trim();
    const existing = await this.prisma.sysRole.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) throw new ConflictException('角色编码已存在');

    const role = await this.prisma.sysRole.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        status: true,
      },
      select: ROLE_BASIC_SELECT,
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'role:create',
      resourceType: 'role',
      resourceId: role.id,
      meta: actor.meta,
      detail: { code: role.code, name: role.name },
    });

    return { ...role, isSystem: false };
  }

  async update(id: string, dto: UpdateRoleDto, actor: ActorContext) {
    const role = await this.prisma.sysRole.findUnique({
      where: { id },
      select: ROLE_BASIC_SELECT,
    });
    if (!role) throw new NotFoundException('角色不存在');

    const data: Prisma.SysRoleUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();

    if (dto.code !== undefined) {
      const nextCode = dto.code.trim();
      if (nextCode !== role.code) {
        if (role.code === SUPER_ADMIN_ROLE_CODE) {
          throw new BadRequestException('系统内置角色不允许修改编码');
        }
        const duplicate = await this.prisma.sysRole.findUnique({
          where: { code: nextCode },
          select: { id: true },
        });
        if (duplicate) throw new ConflictException('角色编码已存在');
        data.code = nextCode;
      }
    }

    if (dto.description !== undefined) {
      data.description = dto.description.trim() || null;
    }

    if (dto.status !== undefined) {
      if (role.code === SUPER_ADMIN_ROLE_CODE && !dto.status) {
        throw new BadRequestException('系统内置角色不允许停用');
      }
      data.status = dto.status;
    }

    if (Object.keys(data).length === 0) {
      return { ...role, isSystem: role.code === SUPER_ADMIN_ROLE_CODE };
    }

    const updated = await this.prisma.sysRole.update({
      where: { id },
      data,
      select: ROLE_BASIC_SELECT,
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'role:update',
      resourceType: 'role',
      resourceId: updated.id,
      meta: actor.meta,
      detail: {
        before: {
          name: role.name,
          code: role.code,
          description: role.description,
          status: role.status,
        },
        after: {
          name: updated.name,
          code: updated.code,
          description: updated.description,
          status: updated.status,
        },
      },
    });

    return {
      ...updated,
      isSystem: updated.code === SUPER_ADMIN_ROLE_CODE,
    };
  }

  async remove(id: string, actor: ActorContext) {
    const role = await this.prisma.sysRole.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
        _count: { select: { users: true } },
      },
    });
    if (!role) throw new NotFoundException('角色不存在');
    if (role.code === SUPER_ADMIN_ROLE_CODE) {
      throw new BadRequestException('系统内置角色不允许删除');
    }
    if (role._count.users > 0) {
      throw new BadRequestException('该角色仍有关联用户，无法删除');
    }

    await this.prisma.sysRole.delete({ where: { id } });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'role:delete',
      resourceType: 'role',
      resourceId: role.id,
      meta: actor.meta,
      detail: { code: role.code, name: role.name },
    });

    return { success: true };
  }

  async updatePermissions(id: string, dto: UpdateRolePermissionsDto, actor: ActorContext) {
    const role = await this.prisma.sysRole.findUnique({
      where: { id },
      select: { id: true, code: true },
    });
    if (!role) throw new NotFoundException('角色不存在');

    const permissionIds = [...new Set(dto.permissionIds)];
    const permissions = permissionIds.length
      ? await this.prisma.sysPermission.findMany({
          where: { id: { in: permissionIds } },
          select: { id: true, code: true },
        })
      : [];
    if (permissions.length !== permissionIds.length) {
      throw new BadRequestException('包含不存在的权限');
    }

    const operatorAssignments = await this.prisma.sysUserRole.findMany({
      where: { userId: actor.actorId },
      select: {
        role: {
          select: {
            code: true,
            status: true,
            permissions: { select: { permission: { select: { code: true } } } },
          },
        },
      },
    });
    const operatorIsSuper = hasSuperAdminRole(operatorAssignments);

    if (role.code === SUPER_ADMIN_ROLE_CODE && !operatorIsSuper) {
      throw new ForbiddenException('只有超级管理员可以修改超级管理员角色');
    }

    if (!operatorIsSuper) {
      const granted = collectGrantedPermissions(operatorAssignments);
      const overreach = permissions.filter((item) => !granted.has(item.code));
      if (overreach.length > 0) {
        throw new ForbiddenException('不能授予超出自身权限范围的权限');
      }
    }

    const currentRows = await this.prisma.sysRolePermission.findMany({
      where: { roleId: role.id },
      select: { permission: { select: { code: true } } },
    });
    const beforeCodes = currentRows.map((item) => item.permission.code).sort();
    const afterCodes = permissions.map((item) => item.code).sort();

    await this.prisma.$transaction(async (tx) => {
      await tx.sysRolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissionIds.length > 0) {
        await tx.sysRolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
        });
      }
    });

    await this.audit.record({
      actorId: actor.actorId,
      action: 'role:update-permissions',
      resourceType: 'role',
      resourceId: role.id,
      meta: actor.meta,
      detail: { roleCode: role.code, before: beforeCodes, after: afterCodes },
    });

    return this.get(id);
  }
}
