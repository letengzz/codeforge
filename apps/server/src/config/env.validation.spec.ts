import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validateEnvironment } from './env.validation.js';

const baseConfig = {
  DATABASE_URL: 'postgresql://codeforge:dev@localhost:5432/codeforge',
  REDIS_URL: 'redis://:dev@localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
};

describe('validateEnvironment', () => {
  it('缺少 DATABASE_URL 时抛出包含字段信息的错误', () => {
    const { DATABASE_URL: _omit, ...rest } = baseConfig;
    expect(() => validateEnvironment(rest)).toThrow(/环境变量校验失败/);
  });

  it('缺少 REDIS_URL 或格式错误时校验失败', () => {
    const { REDIS_URL: _omit, ...rest } = baseConfig;
    expect(() => validateEnvironment(rest)).toThrow(/环境变量校验失败/);
    expect(() => validateEnvironment({ ...baseConfig, REDIS_URL: 'localhost:6379' })).toThrow(
      /REDIS_URL/,
    );
  });

  it('JWT 密钥长度不足或两者相同时校验失败', () => {
    expect(() => validateEnvironment({ ...baseConfig, JWT_ACCESS_SECRET: 'short' })).toThrow(
      /环境变量校验失败/,
    );
    expect(() =>
      validateEnvironment({
        ...baseConfig,
        JWT_REFRESH_SECRET: baseConfig.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/不能相同/);
  });

  it('为可选配置提供默认值并完成类型转换', () => {
    const validated = validateEnvironment(baseConfig);
    expect(validated.PORT).toBe(3000);
    expect(validated.NODE_ENV).toBe('development');
    expect(validated.JWT_ACCESS_TTL).toBe('15m');
    expect(validated.JWT_REFRESH_TTL_DAYS).toBe(14);

    const custom = validateEnvironment({
      ...baseConfig,
      PORT: '4000',
      JWT_REFRESH_TTL_DAYS: '7',
      JWT_ACCESS_TTL: '30m',
      WEB_ORIGIN: 'http://localhost:5173',
      ADMIN_ORIGIN: 'http://localhost:5174',
    });
    expect(custom.PORT).toBe(4000);
    expect(custom.JWT_REFRESH_TTL_DAYS).toBe(7);
    expect(custom.JWT_ACCESS_TTL).toBe('30m');
    expect(custom.WEB_ORIGIN).toBe('http://localhost:5173');
    expect(custom.ADMIN_ORIGIN).toBe('http://localhost:5174');
  });

  it('拒绝非法的 TTL、端口和来源地址', () => {
    expect(() => validateEnvironment({ ...baseConfig, JWT_ACCESS_TTL: '15 minutes' })).toThrow(
      /JWT_ACCESS_TTL/,
    );
    expect(() => validateEnvironment({ ...baseConfig, JWT_REFRESH_TTL_DAYS: '0' })).toThrow(
      /环境变量校验失败/,
    );
    expect(() => validateEnvironment({ ...baseConfig, PORT: '0' })).toThrow(/环境变量校验失败/);
    expect(() => validateEnvironment({ ...baseConfig, WEB_ORIGIN: 'not-a-url' })).toThrow(
      /环境变量校验失败/,
    );
  });
});
