import { SetMetadata } from '@nestjs/common';

export const SKIP_TRANSFORM_KEY = 'skip_transform';

/**
 * 跳过统一响应包装，用于文件下载、流式响应等非 JSON 接口。
 */
export const SkipTransform = () => SetMetadata(SKIP_TRANSFORM_KEY, true);
