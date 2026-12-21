import { PermissionType, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const PASSWORD_HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

interface PermissionSeed {
  code: string;
  name: string;
  type: PermissionType;
  path: string | null;
  method: string | null;
  sort: number;
}

/**
 * 平台 RBAC 权限清单，与 common/constants/permission-codes.ts 保持一致。
 * type=MENU 且 path 非空的权限会作为管理后台菜单返回。
 */
const PERMISSIONS: PermissionSeed[] = [
  {
    code: 'admin:dashboard:read',
    name: '管理首页',
    type: PermissionType.MENU,
    path: '/admin/dashboard',
    method: null,
    sort: 1,
  },
  {
    code: 'admin:user:read',
    name: '用户管理',
    type: PermissionType.MENU,
    path: '/admin/users',
    method: null,
    sort: 2,
  },
  {
    code: 'admin:user:create',
    name: '创建用户',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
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
    code: 'admin:user:disable',
    name: '停用用户',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:role:read',
    name: '角色管理',
    type: PermissionType.MENU,
    path: '/admin/roles',
    method: null,
    sort: 3,
  },
  {
    code: 'admin:role:create',
    name: '创建角色',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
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
    code: 'admin:role:delete',
    name: '删除角色',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:permission:read',
    name: '权限管理',
    type: PermissionType.MENU,
    path: '/admin/permissions',
    method: null,
    sort: 4,
  },
  {
    code: 'admin:team:read',
    name: '团队管理',
    type: PermissionType.MENU,
    path: '/admin/teams',
    method: null,
    sort: 5,
  },
  {
    code: 'admin:project:read',
    name: '项目管理',
    type: PermissionType.MENU,
    path: '/admin/projects',
    method: null,
    sort: 6,
  },
  {
    code: 'admin:plugin:read',
    name: '插件管理',
    type: PermissionType.MENU,
    path: '/admin/plugins',
    method: null,
    sort: 7,
  },
  {
    code: 'admin:plugin:create',
    name: '创建插件',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:plugin:update',
    name: '编辑插件',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:plugin:publish',
    name: '发布插件',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:template:read',
    name: '模板管理',
    type: PermissionType.MENU,
    path: '/admin/templates',
    method: null,
    sort: 8,
  },
  {
    code: 'admin:template:create',
    name: '创建模板',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:template:update',
    name: '编辑模板',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:template:publish',
    name: '发布模板',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:task:read',
    name: '任务管理',
    type: PermissionType.MENU,
    path: '/admin/tasks',
    method: null,
    sort: 9,
  },
  {
    code: 'admin:task:cancel',
    name: '取消任务',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
  },
  {
    code: 'admin:log:read',
    name: '审计日志',
    type: PermissionType.MENU,
    path: '/admin/logs',
    method: null,
    sort: 10,
  },
  {
    code: 'admin:system:read',
    name: '系统配置',
    type: PermissionType.MENU,
    path: '/admin/system',
    method: null,
    sort: 11,
  },
  {
    code: 'admin:system:update',
    name: '修改系统配置',
    type: PermissionType.API,
    path: null,
    method: null,
    sort: 0,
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

    const passwordHash = await argon2.hash(password, PASSWORD_HASH_OPTIONS);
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
