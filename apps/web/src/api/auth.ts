import type { ApiResponse, AuthTokens, LoginResult, LoginUser, RegisterPayload } from '@/types/api';
import { getStoredRefreshToken, http, setAccessToken, setStoredRefreshToken } from './http';

export interface LoginParams {
  account: string;
  password: string;
}

export type RegisterParams = RegisterPayload;

export async function loginApi(params: LoginParams): Promise<LoginResult> {
  const result = (await http.post('/auth/login', params)) as unknown as ApiResponse<LoginResult>;
  setAccessToken(result.data.accessToken);
  setStoredRefreshToken(result.data.refreshToken);
  return result.data;
}

export async function registerApi(params: RegisterParams): Promise<LoginUser> {
  const result = (await http.post('/auth/register', params)) as unknown as ApiResponse<LoginUser>;
  return result.data;
}

export async function refreshApi(): Promise<string> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) {
    throw new Error('缺少刷新令牌');
  }
  const result = (await http.post('/auth/refresh', {
    refreshToken,
  })) as unknown as ApiResponse<AuthTokens>;
  setAccessToken(result.data.accessToken);
  if (result.data.refreshToken) {
    setStoredRefreshToken(result.data.refreshToken);
  }
  return result.data.accessToken;
}

export async function getMeApi(): Promise<LoginUser> {
  const result = (await http.get('/auth/me')) as unknown as ApiResponse<LoginUser>;
  return result.data;
}

export async function logoutApi(): Promise<void> {
  try {
    await http.post('/auth/logout');
  } finally {
    setAccessToken(null);
    setStoredRefreshToken(null);
  }
}
