import { PermissionType, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

interface PermissionSeed {
  code: string;
  name: string;
  type: PermissionType;
  path: string | null;
  method: string | null;
  sort: number;
}

const PERMISSIONS: PermissionSeed[] = [
  {
    code: 'admin:dashboard:read',
    name: '查看管理首页',
    type: PermissionType.MENU,
    path: '/dashboard',
    method: null,
    sort: 1,
  },
  {
    code: 'admin:user:list',
    name: '查看用户',
    type: PermissionType.MENU,
    path: '/users',
    method: null,
    sort: 2,
  },
  {
    code: 'admin:user:update',
    name: '编辑用户',
    type: PermissionType.API,
    path: '/api/v1/admin/users/:id',
    method: 'PATCH',
    sort: 0,
  },
  {
    code: 'admin:role:list',
    name: '查看角色',
    type: PermissionType.MENU,
    path: '/roles',
    method: null,
    sort: 3,
  },
  {
    code: 'admin:role:update',
    name: '编辑角色',
    type: PermissionType.API,
    path: '/api/v1/admin/roles/:id',
    method: 'PATCH',
    sort: 0,
  },
  {
    code: 'admin:permission:list',
    name: '查看权限',
    type: PermissionType.MENU,
    path: '/permissions',
    method: null,
    sort: 4,
  },
  {
    code: 'admin:project:list',
    name: '查看项目',
    type: PermissionType.MENU,
    path: '/projects',
    method: null,
    sort: 5,
  },
  {
    code: 'admin:plugin:manage',
    name: '管理插件',
    type: PermissionType.MENU,
    path: '/plugins',
    method: null,
    sort: 6,
  },
  {
    code: 'admin:template:manage',
    name: '管理模板',
    type: PermissionType.MENU,
    path: '/templates',
    method: null,
    sort: 7,
  },
  {
    code: 'admin:task:list',
    name: '查看任务',
    type: PermissionType.MENU,
    path: '/tasks',
    method: null,
    sort: 8,
  },
  {
    code: 'admin:log:list',
    name: '查看操作日志',
    type: PermissionType.MENU,
    path: '/logs',
    method: null,
    sort: 9,
  },
];

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`缺少必需的环境变量：${name}`);
  }
  return value;
}

async function seedPermissions(): Promise<void> {
  for (const item of PERMISSIONS) {
    await prisma.sysPermission.upsert({
      where: { code: item.code },
      update: {
        name: item.name,
        type: item.type,
        path: item.path,
        method: item.method,
        sort: item.sort,
      },
      create: item,
    });
  }
}

async function seedSuperAdmin(): Promise<void> {
  const role = await prisma.sysRole.upsert({
    where: { code: 'SUPER_ADMIN' },
    update: {
      name: '超级管理员',
      description: '平台最高管理角色',
      status: true,
    },
    create: {
      code: 'SUPER_ADMIN',
      name: '超级管理员',
      description: '平台最高管理角色',
      status: true,
    },
  });

  const permissionRows = await prisma.sysPermission.findMany({
    select: { id: true },
  });

  for (const permission of permissionRows) {
    await prisma.sysRolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: role.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: {
        roleId: role.id,
        permissionId: permission.id,
      },
    });
  }

  const username = readRequiredEnv('BOOTSTRAP_ADMIN_USERNAME');
  const nickname = process.env.BOOTSTRAP_ADMIN_NICKNAME?.trim() || '超级管理员';

  let admin = await prisma.sysUser.findUnique({ where: { username } });

  if (!admin) {
    const email = readRequiredEnv('BOOTSTRAP_ADMIN_EMAIL');
    const password = readRequiredEnv('BOOTSTRAP_ADMIN_PASSWORD');

    const emailOwner = await prisma.sysUser.findUnique({ where: { email } });
    if (emailOwner) {
      throw new Error(`邮箱 ${email} 已被用户 ${emailOwner.username} 占用`);
    }

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    admin = await prisma.sysUser.create({
      data: {
        username,
        email,
        passwordHash,
        nickname,
      },
    });
  }

  await prisma.sysUserRole.upsert({
    where: {
      userId_roleId: {
        userId: admin.id,
        roleId: role.id,
      },
    },
    update: {},
    create: {
      userId: admin.id,
      roleId: role.id,
    },
  });
}

async function main(): Promise<void> {
  await seedPermissions();
  await seedSuperAdmin();
  console.log('管理员初始化完成');
}

main()
  .catch((error: unknown) => {
    console.error('Seed 执行失败：', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
