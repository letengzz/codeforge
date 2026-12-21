import { Injectable, Logger } from '@nestjs/common';
import { OperationResult, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RequestMeta } from '../../common/types/authenticated-user.js';

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  result?: OperationResult;
  meta?: RequestMeta;
  detail?: Record<string, unknown>;
}

/**
 * 审计日志服务：写入 sys_operation_log。
 * 调用方必须保证 detail 中不包含密码哈希、Token、密钥等敏感信息；日志写入失败不影响主流程。
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.sysOperationLog.create({
        data: {
          actorId: entry.actorId ?? null,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId ?? null,
          result: entry.result ?? OperationResult.SUCCESS,
          ip: entry.meta?.ip,
          userAgent: entry.meta?.userAgent,
          detail: entry.detail ? (entry.detail as Prisma.InputJsonValue) : undefined,
        },
      });
    } catch (error) {
      this.logger.error(
        `写入审计日志失败: ${entry.action}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
