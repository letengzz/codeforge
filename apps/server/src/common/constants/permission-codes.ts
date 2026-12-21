export const PermissionCode = {
  DashboardRead: 'admin:dashboard:read',

  UserRead: 'admin:user:read',
  UserCreate: 'admin:user:create',
  UserUpdate: 'admin:user:update',
  UserDisable: 'admin:user:disable',

  RoleRead: 'admin:role:read',
  RoleCreate: 'admin:role:create',
  RoleUpdate: 'admin:role:update',
  RoleDelete: 'admin:role:delete',

  PermissionRead: 'admin:permission:read',

  TeamRead: 'admin:team:read',
  ProjectRead: 'admin:project:read',

  PluginRead: 'admin:plugin:read',
  PluginCreate: 'admin:plugin:create',
  PluginUpdate: 'admin:plugin:update',
  PluginPublish: 'admin:plugin:publish',

  TemplateRead: 'admin:template:read',
  TemplateCreate: 'admin:template:create',
  TemplateUpdate: 'admin:template:update',
  TemplatePublish: 'admin:template:publish',

  TaskRead: 'admin:task:read',
  TaskCancel: 'admin:task:cancel',
  LogRead: 'admin:log:read',
  SystemRead: 'admin:system:read',
  SystemUpdate: 'admin:system:update',
} as const;

export type PermissionCodeValue = (typeof PermissionCode)[keyof typeof PermissionCode];

/**
 * 平台超级管理员角色编码。系统内置角色，禁止删除与停用。
 */
export const SUPER_ADMIN_ROLE_CODE = 'SUPER_ADMIN';
