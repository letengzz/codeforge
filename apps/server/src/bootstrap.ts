import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { TransformInterceptor } from './common/interceptors/transform.interceptor.js';

/**
 * 统一的全局配置：前缀、安全头、CORS、校验、异常过滤、响应包装与 Swagger。
 * main.ts 与 e2e 测试共用，确保测试覆盖真实运行配置。
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const env = config.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? 'development';

  app.setGlobalPrefix('api/v1');
  app.use(helmet());

  const origins = [config.get<string>('WEB_ORIGIN'), config.get<string>('ADMIN_ORIGIN')]
    .filter((value): value is string => typeof value === 'string')
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  app.enableCors({
    origin: origins.length > 0 ? origins : ['http://localhost:5173'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor(app.get(Reflector)));

  if (env !== 'production' && env !== 'test') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('CodeForge API')
      .setDescription('CodeForge 平台 API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  app.enableShutdownHooks();
}
