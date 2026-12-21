import { SUPER_ADMIN_ROLE_CODE } from '../constants/permission-codes.js';

export interface RoleAssignmentShape {
  role: {
    code: string;
    status: boolean;
    permissions: Array<{ permission: { code: string } }>;
  };
}

export function hasSuperAdminRole(assignments: RoleAssignmentShape[]): boolean {
  return assignments.some((item) => item.role.status && item.role.code === SUPER_ADMIN_ROLE_CODE);
}

/**
 * 汇总用户通过“启用中的角色”获得的权限编码集合。
 */
export function collectGrantedPermissions(assignments: RoleAssignmentShape[]): Set<string> {
  const active = assignments.filter((item) => item.role.status);
  return new Set(active.flatMap((item) => item.role.permissions.map((rp) => rp.permission.code)));
}
