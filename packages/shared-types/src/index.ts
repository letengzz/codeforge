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
