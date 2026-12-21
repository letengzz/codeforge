import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

class EnvironmentVariables {
  @IsString()
  @MinLength(1)
  DATABASE_URL!: string;

  @IsString()
  @Matches(/^rediss?:\/\//, {
    message: 'REDIS_URL 必须以 redis:// 或 rediss:// 开头',
  })
  REDIS_URL!: string;

  @IsString()
  @MinLength(32, { message: 'JWT_ACCESS_SECRET 长度至少 32 位' })
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @MinLength(32, { message: 'JWT_REFRESH_SECRET 长度至少 32 位' })
  JWT_REFRESH_SECRET!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+[smhd]$/, {
    message: 'JWT_ACCESS_TTL 格式应为数字加 s/m/h/d，例如 15m',
  })
  JWT_ACCESS_TTL: string = '15m';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  JWT_REFRESH_TTL_DAYS: number = 14;

  @IsOptional()
  @IsInt()
  @Min(1)
  PORT: number = 3000;

  @IsOptional()
  @IsString()
  NODE_ENV: string = 'development';

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  WEB_ORIGIN?: string;

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  ADMIN_ORIGIN?: string;
}

export function validateEnvironment(config: Record<string, unknown>) {
  const normalized = {
    ...config,
    PORT: config.PORT ? Number(config.PORT) : 3000,
    JWT_REFRESH_TTL_DAYS: config.JWT_REFRESH_TTL_DAYS ? Number(config.JWT_REFRESH_TTL_DAYS) : 14,
  };
  const validated = plainToInstance(EnvironmentVariables, normalized, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length) {
    throw new Error(
      `环境变量校验失败：${errors
        .map((error) => Object.values(error.constraints ?? {}).join(', '))
        .join('; ')}`,
    );
  }

  if (validated.JWT_ACCESS_SECRET === validated.JWT_REFRESH_SECRET) {
    throw new Error('环境变量校验失败：JWT_ACCESS_SECRET 与 JWT_REFRESH_SECRET 不能相同');
  }

  return validated;
}
