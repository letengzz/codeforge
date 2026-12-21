import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator.js';
import { SUPER_ADMIN_ROLE_CODE } from '../constants/permission-codes.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedRequest } from '../types/authenticated-user.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.id;
    if (!userId) throw new ForbiddenException('缺少用户身份');

    const assignments = await this.prisma.sysUserRole.findMany({
      where: { userId },
      select: {
        role: {
          select: {
            code: true,
            status: true,
            permissions: {
              select: {
                permission: {
                  select: { code: true },
                },
              },
            },
          },
        },
      },
    });

    const activeRoles = assignments.map((item) => item.role).filter((role) => role.status);

    if (activeRoles.some((role) => role.code === SUPER_ADMIN_ROLE_CODE)) {
      return true;
    }

    const granted = new Set(
      activeRoles.flatMap((role) => role.permissions.map((item) => item.permission.code)),
    );

    const allowed = required.every((code) => granted.has(code));
    if (!allowed) throw new ForbiddenException('无权执行此操作');
    return true;
  }
}
