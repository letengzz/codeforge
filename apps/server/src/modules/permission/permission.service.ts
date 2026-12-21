import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

const PERMISSION_SELECT = {
  id: true,
  parentId: true,
  name: true,
  code: true,
  type: true,
  path: true,
  method: true,
  sort: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class PermissionService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.sysPermission.findMany({
      orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
      select: PERMISSION_SELECT,
    });
  }
}
