import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from './http-exception.filter.js';

function createHost(url = '/api/v1/test') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const request = { method: 'GET', url } as Request;
  const response = { status } as unknown as Response;
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('将 HttpException 转换为统一错误结构并合并校验消息', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host, status, json } = createHost('/api/v1/auth/login');

    filter.catch(new BadRequestException(['用户名不能为空', '密码不能为空']), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 400,
        message: '用户名不能为空; 密码不能为空',
        data: null,
        path: '/api/v1/auth/login',
      }),
    );
    expect(typeof json.mock.calls[0]?.[0]?.timestamp).toBe('number');
  });

  it('保留 NotFoundException 的状态码与消息', () => {
    const { host, status, json } = createHost('/api/v1/admin/roles/1');
    filter.catch(new NotFoundException('角色不存在'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 404, message: '角色不存在', data: null }),
    );
  });

  it('未知异常返回 500 且不泄漏堆栈', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host, status, json } = createHost('/api/v1/health');

    filter.catch(new Error('secret-stack-detail'), host);

    expect(status).toHaveBeenCalledWith(500);
    const payload = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      code: 500,
      message: '服务器内部错误',
      data: null,
      path: '/api/v1/health',
    });
    expect(JSON.stringify(payload)).not.toContain('secret-stack-detail');
  });
});
