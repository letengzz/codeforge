/**
 * 后端统一响应结构。
 */
export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

/**
 * 统一分页数据结构。
 */
export interface PaginatedData<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 统一错误响应结构。
 */
export interface ApiErrorResponse {
  code: number;
  message: string;
  data: null;
  timestamp: number;
  path: string;
}

export type Nullable<T> = T | null;

/**
 * 团队与项目共享类型：前后端字段命名与接口返回保持一致。
 */
export type TeamRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export type ProjectRole = 'OWNER' | 'MAINTAINER' | 'DEVELOPER' | 'VIEWER';

export type ProjectScope = 'PERSONAL' | 'TEAM';

export interface TeamSummary {
  id: string;
  name: string;
  code: string;
  slug?: string;
  description: string | null;
  ownerId: string;
  status: 'ACTIVE' | 'DISABLED' | 'ARCHIVED';
  myRole: TeamRole;
  memberCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeamOption {
  id: string;
  name: string;
  code: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  scopeType: ProjectScope;
  teamId: string | null;
  team?: TeamOption | null;
  ownerId: string;
  status: string;
  myRole: ProjectRole | null;
  createdAt: string;
  updatedAt: string;
}
