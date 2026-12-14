import { NestFactory } from '@nestjs/core';
import { NodeAdapter } from '@nestjs/platform-node';
import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { createAppValidationPipe } from './common/pipes/app-validation.pipe.js';

/** Creates the app, applies global prefix, versioning, CORS, validation and Swagger, then starts listening. */
async function bootstrap() {
  const app = await NestFactory.create(AppModule, new NodeAdapter(), {
    instrument: ObserveInstrument,
  });

  const configService = app.get(ConfigService);
  const frontendUrl = configService.get<string>('FRONTEND_URL', 'http://localhost:5173');
  const port = configService.get<number>('PORT', 3000);

  // Lets the container stop cleanly on SIGTERM (Render sends it on every deploy): finishes requests, closes DB connections.
  app.enableShutdownHooks();

  app.setGlobalPrefix('api');

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  const isProduction = process.env.NODE_ENV === 'production';
  app.enableCors({
    origin: isProduction
      ? [frontendUrl]
      : [frontendUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
  });

  app.useGlobalPipes(createAppValidationPipe());

  // Building the Swagger document scans every route at boot; set SWAGGER_ENABLED=false to skip it in dev.
  const swaggerEnabled = !isProduction && configService.get<string>('SWAGGER_ENABLED', 'true') !== 'false';
  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('AIdotIO RAG API')
      .setDescription('RAG Assistant API')
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'Authorization',
          description: 'Enter JWT bearer token',
          in: 'header',
        },
        'JWT-auth',
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'docs/json',
      yamlDocumentUrl: 'docs/yaml',
    });
  }

  await app.listen(port);
  console.log(`🚀 Application running on: http://localhost:${port}/api/v1`);
  if (swaggerEnabled) {
    console.log(`📚 Swagger documentation at: http://localhost:${port}/docs`);
  }
  console.log(`🔒 CORS locked to frontend: ${frontendUrl}`);
}
await bootstrap();
