import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { SKIP_TRANSFORM_KEY } from '../decorators/skip-transform.decorator.js';
import { TransformInterceptor } from './transform.interceptor.js';

class DummyController {}

function createContext(handler: () => unknown): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => DummyController,
  } as unknown as ExecutionContext;
}

function createNext<T>(value: T): CallHandler<T> {
  return { handle: () => of(value) } as CallHandler<T>;
}

describe('TransformInterceptor', () => {
  const interceptor = new TransformInterceptor(new Reflector());

  it('将返回值包装为统一响应结构', async () => {
    const handler = () => ({ id: '1' });
    const result = await lastValueFrom(
      interceptor.intercept(createContext(handler), createNext({ id: '1' })),
    );
    expect(result).toMatchObject({
      code: 0,
      message: 'success',
      data: { id: '1' },
    });
    expect(typeof (result as { timestamp: number }).timestamp).toBe('number');
  });

  it('标记 SkipTransform 时跳过包装', async () => {
    const handler = () => undefined;
    Reflect.defineMetadata(SKIP_TRANSFORM_KEY, true, handler);
    const result = await lastValueFrom(
      interceptor.intercept(createContext(handler), createNext('raw-body')),
    );
    expect(result).toBe('raw-body');
  });
});
