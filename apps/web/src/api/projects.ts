import type {
  ApiResponse,
  PaginatedData,
  ProjectScope,
  ProjectSummary,
} from '@codeforge/shared-types';
import { http } from './http';

export interface ListProjectsParams {
  page?: number;
  pageSize?: number;
  keyword?: string;
  scopeType?: ProjectScope;
}

export interface CreateProjectParams {
  name: string;
  description?: string;
  scopeType: ProjectScope;
  teamId?: string;
}

export async function listProjectsApi(
  params: ListProjectsParams = {},
): Promise<PaginatedData<ProjectSummary>> {
  const result = (await http.get('/projects', { params })) as unknown as ApiResponse<
    PaginatedData<ProjectSummary>
  >;
  return result.data;
}

export async function createProjectApi(params: CreateProjectParams): Promise<ProjectSummary> {
  const result = (await http.post('/projects', params)) as unknown as ApiResponse<ProjectSummary>;
  return result.data;
}
