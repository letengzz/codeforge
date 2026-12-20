import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

const KEEP_ALIVE_INTERVAL_MS = 60_000;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();

  // 任务队列尚未接入，先保持进程存活，后续由 BullMQ Worker 消费任务维持事件循环。
  const keepAlive = setInterval(() => undefined, KEEP_ALIVE_INTERVAL_MS);

  const shutdown = (signal: string): void => {
    Logger.log(`Received ${signal}, shutting down`, 'Bootstrap');
    clearInterval(keepAlive);
    void app.close();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  Logger.log('CodeForge Worker started', 'Bootstrap');
}

await bootstrap();
