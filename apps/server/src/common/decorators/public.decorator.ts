import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'is_public';

/**
 * 标记接口为公开接口，跳过全局 JWT 认证。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
