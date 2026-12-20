import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  const config = new DocumentBuilder()
    .setTitle('EntradasYa Multi-Tenant Kubernetes Control Plane API (AWS EKS + OpenTofu)')
    .setDescription(
      'Plano de control DevSecOps dedicado al despliegue multi-tenant de los 8 microservicios de EntradasYa ' +
        'sobre Amazon EKS mediante OpenTofu, Checkov, verificación criptográfica Cosign y Namespaces aislados.',
    )
    .setVersion('2.0.0')
    .addTag('EKS Base Cluster')
    .addTag('Tenants (EntradasYa EKS)')
    .addTag('Audit')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`================================================================`);
  logger.log(`EntradasYa EKS Control Plane API:   http://localhost:${port}`);
  logger.log(`Swagger Interactive Docs:           http://localhost:${port}/docs`);
  logger.log(`WebSocket Xterm Stream Gateway:     ws://localhost:${port}`);
  logger.log(`================================================================`);
}

bootstrap();
