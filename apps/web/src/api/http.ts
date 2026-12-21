import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

const REFRESH_TOKEN_KEY = 'codeforge.refresh_token';

let accessToken: string | null = null;
let refreshHandler: (() => Promise<string>) | null = null;
let refreshing: Promise<string> | null = null;

/**
 * 访问令牌仅保存在内存中；刷新令牌按当前后端 JSON Body 方案持久化到 localStorage，
 * 用于页面刷新后恢复会话。生产环境接入 HttpOnly Cookie 后应移除这里的持久化逻辑。
 */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getStoredRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // 隐私模式或存储被禁用时忽略
  }
}

export function setRefreshHandler(handler: () => Promise<string>): void {
  refreshHandler = handler;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined;
    if (typeof data?.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  timeout: 15000,
  withCredentials: true,
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  async (error: AxiosError) => {
    const original = error.config as
      (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (
      error.response?.status !== 401 ||
      !original ||
      original._retry ||
      original.url?.includes('/auth/login') ||
      original.url?.includes('/auth/refresh') ||
      original.url?.includes('/auth/register')
    ) {
      return Promise.reject(error);
    }

    if (!refreshHandler) return Promise.reject(error);

    original._retry = true;
    try {
      refreshing ??= refreshHandler().finally(() => {
        refreshing = null;
      });
      const newToken = await refreshing;
      original.headers.Authorization = `Bearer ${newToken}`;
      return http(original);
    } catch (refreshError) {
      setAccessToken(null);
      window.dispatchEvent(new CustomEvent('auth:expired'));
      return Promise.reject(refreshError);
    }
  },
);
