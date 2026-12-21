import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);

  const config = app.get(ConfigService);
  const port = Number(config.get('PORT') ?? process.env.PORT ?? 3000);
  await app.listen(port);
  app.get(Logger).log(`CodeForge API 已启动: http://localhost:${port}/api/v1`);
}

void bootstrap();
