export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

export interface LoginUser {
  id: string;
  username: string;
  nickname: string | null;
  email?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user?: LoginUser;
}

export interface LoginResult extends AuthTokens {
  refreshToken: string;
  user: LoginUser;
}

export interface RegisterPayload {
  username: string;
  password: string;
  email: string;
  nickname?: string;
}
