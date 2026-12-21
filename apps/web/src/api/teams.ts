import type { ApiResponse, PaginatedData, TeamOption, TeamSummary } from '@codeforge/shared-types';
import { http } from './http';

export interface ListTeamsParams {
  page?: number;
  pageSize?: number;
  keyword?: string;
}

export async function listTeamsApi(
  params: ListTeamsParams = {},
): Promise<PaginatedData<TeamSummary>> {
  const result = (await http.get('/teams', { params })) as unknown as ApiResponse<
    PaginatedData<TeamSummary>
  >;
  return result.data;
}

export function toTeamOptions(teams: TeamSummary[]): TeamOption[] {
  return teams.map((team) => ({ id: team.id, name: team.name, code: team.code }));
}
